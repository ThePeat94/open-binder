// Package collections holds the user's own cards: where they are, how they are tagged, and lists from other apps.
package collections

import (
	"context"
	"slices"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

// Unsorted is the place for cards that are in none of the user's collections. It always exists and stays as it is.
const Unsorted = 0

// Colors of collections. Gray is for the unsorted cards.
var Colors = []string{"teal", "amber", "blue", "orange", "red", "green", "violet", "pink", "gray"}

type Collection struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Color  string `json:"color"`
	Note   string `json:"note"`
	Pinned bool   `json:"pinned"`
	// CoverCardID is the chosen card, nil when the most valuable one is the cover.
	CoverCardID *string     `json:"coverCardId"`
	Cards       int         `json:"cards"`
	Prints      int         `json:"prints"`
	Value       float64     `json:"value"`
	LastAddedAt *store.Time `json:"lastAddedAt"`
	// BinderSheets is how many a real binder of the user has, zero when the user has not told.
	BinderSheets int `json:"binderSheets"`
	// ToSort is how many cards still have to go to their place in this binder.
	ToSort int `json:"toSort"`
	// Cover is nil without cards.
	Cover *cards.Cover `json:"cover"`
}

// Patch changes only the fields that are set. An empty cover card means that the collection has none.
type Patch struct {
	Name        *string
	Color       *string
	Note        *string
	Pinned      *bool
	CoverCardID *string
}

// Deleted is everything it takes to bring a collection back.
type Deleted struct {
	ID          int
	Name        string
	Color       string
	Note        string
	Pinned      bool
	CoverCardID *string
	Copies      []DatedCopy
	// KeepCards says that the cards are now unsorted.
	KeepCards bool
}

var (
	errCollectionGone  = apperr.NotFound("collectionGone")
	errUnsortedIsFixed = apperr.Conflict("unsortedIsFixed", nil)
)

func List(ctx context.Context, db store.DB) ([]Collection, error) { return read(ctx, db, "") }

func read(ctx context.Context, db store.DB, condition string, args ...any) ([]Collection, error) {
	rows, err := db.Query(ctx, `
		SELECT collections.id, collections.name, collections.color, collections.note, collections.pinned,
		  collections.cover_card_id, coalesce(sum(entries.quantity), 0), count(DISTINCT entries.card_id),
		  coalesce(sum(`+entryValue+`), 0)::float8, max(entries.added_at),
		  coalesce(collections.cover_card_id,
		    (array_agg(entries.card_id ORDER BY `+entryPrice+` DESC NULLS LAST, entries.id))[1], ''),
		  `+binderSheets+`, coalesce(sum(entries.to_sort), 0)
		FROM collections
		LEFT JOIN entries ON entries.collection_id = collections.id
		LEFT JOIN cards ON cards.id = entries.card_id
		`+condition+`
		GROUP BY collections.id
		ORDER BY collections.id = 0, lower(collections.name)`, args...)
	if err != nil {
		return nil, err
	}
	coverIDs := []string{}
	found, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Collection, error) {
		var c Collection
		var coverID string
		err := row.Scan(&c.ID, &c.Name, &c.Color, &c.Note, &c.Pinned, &c.CoverCardID, &c.Cards, &c.Prints, &c.Value,
			&c.LastAddedAt, &coverID, &c.BinderSheets, &c.ToSort)
		if c.BinderSheets == 0 {
			c.ToSort = 0
		}
		coverIDs = append(coverIDs, coverID)
		return c, err
	})
	if err != nil {
		return nil, err
	}
	covers, err := cards.ReadCovers(ctx, db, coverIDs)
	for index, id := range coverIDs {
		found[index].Cover = covers[id]
	}
	return found, err
}

// UsualCollection is for cards when nobody chose one: the first of the user, or Unsorted when there is none.
func UsualCollection(ctx context.Context, db store.DB) (int, error) {
	var id int
	err := db.QueryRow(ctx, "SELECT id FROM collections ORDER BY id = $1, id LIMIT 1", Unsorted).Scan(&id)
	return id, err
}

// Create chooses a color itself when there is none.
func Create(ctx context.Context, db store.DB, name, color string) (*Collection, error) {
	var created *Collection
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		id, err := create(ctx, tx, name, color)
		if err != nil {
			return err
		}
		found, err := read(ctx, tx, "WHERE collections.id = $1", id)
		if err != nil {
			return err
		}
		created = &found[0]
		return nil
	})
	return created, err
}

func create(ctx context.Context, tx pgx.Tx, name, color string) (int, error) {
	if err := assertNameIsFree(ctx, tx, name, nil); err != nil {
		return 0, err
	}
	if color == "" {
		var err error
		if color, err = unusedColor(ctx, tx); err != nil {
			return 0, err
		}
	}
	var id int
	err := tx.QueryRow(ctx, "INSERT INTO collections (name, color) VALUES ($1, $2) RETURNING id", name, color).Scan(&id)
	return id, err
}

// unusedColor is the first color that the fewest others have, as in frontend/src/shared/collections.ts.
func unusedColor(ctx context.Context, tx pgx.Tx) (string, error) {
	rows, err := tx.Query(ctx, "SELECT color FROM collections")
	if err != nil {
		return "", err
	}
	used, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return "", err
	}
	uses := map[string]int{}
	for _, color := range used {
		uses[color]++
	}
	return slices.MinFunc(Colors[:len(Colors)-1], func(a, b string) int { return uses[a] - uses[b] }), nil
}

func Update(ctx context.Context, db store.DB, id int, patch Patch) error {
	if id == Unsorted {
		return errUnsortedIsFixed
	}
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		if patch.Name != nil {
			if err := assertNameIsFree(ctx, tx, *patch.Name, &id); err != nil {
				return err
			}
		}
		if err := cards.AssertCoverExists(ctx, tx, patch.CoverCardID); err != nil {
			return err
		}
		changed, err := tx.Exec(ctx, `
			UPDATE collections SET name = coalesce($2, name), color = coalesce($3, color), note = coalesce($4, note),
			  pinned = coalesce($5, pinned), cover_card_id = nullif(coalesce($6, cover_card_id), '')
			WHERE id = $1`,
			id, patch.Name, patch.Color, patch.Note, patch.Pinned, patch.CoverCardID)
		if err == nil && changed.RowsAffected() == 0 {
			return errCollectionGone
		}
		return err
	})
}

// Delete makes the cards unsorted or deletes them too. It answers what was in the collection, so that it can come back.
func Delete(ctx context.Context, db store.DB, id int, keepCards bool) ([]DatedCopy, error) {
	if id == Unsorted {
		return nil, errUnsortedIsFixed
	}
	var copies []DatedCopy
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		var err error
		if copies, err = readCopies(ctx, tx, id); err != nil {
			return err
		}
		if keepCards {
			if err := putCopies(ctx, tx, inCollection(copies, Unsorted)); err != nil {
				return err
			}
		}
		deleted, err := tx.Exec(ctx, "DELETE FROM collections WHERE id = $1", id)
		if err == nil && deleted.RowsAffected() == 0 {
			return errCollectionGone
		}
		return err
	})
	return copies, err
}

// Restore uses the old ID, unless another collection has it by now. Kept cards that are no longer unsorted stay where
// they are now.
func Restore(ctx context.Context, db store.DB, deleted Deleted) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		if err := assertNameIsFree(ctx, tx, deleted.Name, nil); err != nil {
			return err
		}
		id := deleted.ID
		err := tx.QueryRow(ctx, `
			INSERT INTO collections (id, name, color, note, pinned, cover_card_id)
			VALUES (
			  CASE WHEN $1 <= (SELECT last_value FROM collections_id_seq) AND $1 NOT IN (SELECT id FROM collections)
			    THEN $1 ELSE nextval('collections_id_seq') END, $2, $3, $4, $5, $6)
			RETURNING id`,
			deleted.ID, deleted.Name, deleted.Color, deleted.Note, deleted.Pinned, deleted.CoverCardID).Scan(&id)
		if err != nil {
			return err
		}
		if !deleted.KeepCards {
			return putCopies(ctx, tx, inCollection(deleted.Copies, id))
		}
		moves := make([]Move, len(deleted.Copies))
		for index, copy := range inCollection(deleted.Copies, Unsorted) {
			moves[index] = Move{Copy: copy.Copy, To: id, AddedAt: &copy.AddedAt, ToSort: copy.ToSort}
		}
		_, err = moveCopies(ctx, tx, moves)
		return err
	})
}

func assertNameIsFree(ctx context.Context, tx pgx.Tx, name string, ownID *int) error {
	var isTaken bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS (
		  SELECT 1 FROM collections WHERE lower(name) = lower($1::text COLLATE "C") AND id IS DISTINCT FROM $2
		)`, name, ownID).Scan(&isTaken)
	if err == nil && isTaken {
		return apperr.Conflict("collectionExists", apperr.Params{"name": name})
	}
	return err
}
