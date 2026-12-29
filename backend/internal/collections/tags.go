package collections

import (
	"context"
	"errors"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

var errTagGone = apperr.NotFound("tagGone")

type Tag struct {
	Name string `json:"name"`
	// Cards counts every copy.
	Cards int `json:"cards"`
	// Missing is how many different cards with this tag are not in the collection.
	Missing int `json:"missing"`
}

type SharedTag struct {
	Name    string `json:"name"`
	IsOnAll bool   `json:"isOnAll"`
}

// TagChange gives cards a tag or takes it away.
type TagChange struct {
	Tag     string   `json:"tag"`
	IsSet   bool     `json:"isSet"`
	CardIDs []string `json:"cardIds"`
}

func ListTags(ctx context.Context, db store.DB) ([]Tag, error) {
	rows, err := db.Query(ctx, `
		SELECT tags.name, coalesce(sum(quantity), 0), count(*) - count(quantity)
		FROM tags JOIN card_tags ON tag_id = tags.id LEFT JOIN owned_cards USING (oracle_id)
		GROUP BY tags.id ORDER BY lower(tags.name)`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Tag])
}

func CardTags(ctx context.Context, db store.DB, oracleID string) ([]string, error) {
	rows, err := db.Query(ctx,
		"SELECT name FROM tags JOIN card_tags ON tag_id = tags.id WHERE oracle_id = $1 ORDER BY lower(name)", oracleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// SharedTags answers the tags that at least one of the cards has.
func SharedTags(ctx context.Context, db store.DB, cardIDs []string) ([]SharedTag, error) {
	rows, err := db.Query(ctx, `
		WITH chosen AS (SELECT DISTINCT oracle_id FROM cards WHERE id = ANY ($1))
		SELECT tags.name, count(*) = (SELECT count(*) FROM chosen)
		FROM chosen JOIN card_tags USING (oracle_id) JOIN tags ON tags.id = tag_id
		GROUP BY tags.id ORDER BY lower(tags.name)`, cardIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[SharedTag])
}

// SetCardTags creates missing tags and removes tags that no card uses any more.
func SetCardTags(ctx context.Context, db store.DB, oracleID string, names []string) ([]string, error) {
	var tags []string
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "DELETE FROM card_tags WHERE oracle_id = $1", oracleID); err != nil {
			return err
		}
		if err := createTags(ctx, tx, names...); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO card_tags (oracle_id, tag_id)
			SELECT $1, id FROM tags WHERE lower(name) IN (SELECT lower(wanted COLLATE "C") FROM unnest($2::text[]) AS wanted)`,
			oracleID, names); err != nil {
			return err
		}
		err := dropUnusedTags(ctx, tx)
		if err != nil {
			return err
		}
		tags, err = CardTags(ctx, tx, oracleID)
		return err
	})
	return tags, err
}

// ChangeTags answers with the cards that have really changed, so that exactly this can be taken back.
func ChangeTags(ctx context.Context, db store.DB, changes []TagChange) ([]TagChange, error) {
	done := []TagChange{}
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		for _, change := range changes {
			var err error
			if change.CardIDs, err = changeTag(ctx, tx, change); err != nil {
				return err
			}
			if len(change.CardIDs) > 0 {
				done = append(done, change)
			}
		}
		return dropUnusedTags(ctx, tx)
	})
	return done, err
}

// changeTag answers one printing for every card that has changed: the first one in the list, because a tag belongs to a
// card with all its printings.
func changeTag(ctx context.Context, tx pgx.Tx, change TagChange) ([]string, error) {
	query := `
		DELETE FROM card_tags WHERE tag_id = $1 AND oracle_id IN (SELECT oracle_id FROM cards WHERE id = ANY ($2))
		RETURNING oracle_id`
	if change.IsSet {
		query = `
			INSERT INTO card_tags (tag_id, oracle_id) SELECT $1, oracle_id FROM cards WHERE id = ANY ($2)
			ON CONFLICT DO NOTHING RETURNING oracle_id`
		if err := createTags(ctx, tx, change.Tag); err != nil {
			return nil, err
		}
	}
	tagID, err := findTag(ctx, tx, change.Tag)
	if errors.Is(err, errTagGone) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, query, tagID, change.CardIDs)
	if err != nil {
		return nil, err
	}
	changed, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, err
	}
	rows, err = tx.Query(ctx, `
		SELECT (array_agg(id ORDER BY place))[1]
		FROM unnest($1::text[]) WITH ORDINALITY AS listed (id, place) JOIN cards USING (id)
		WHERE oracle_id = ANY ($2) GROUP BY oracle_id ORDER BY min(place)`, change.CardIDs, changed)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

// RenameTag joins the tag with another one of the new name.
func RenameTag(ctx context.Context, db store.DB, name, newName string) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		id, err := findTag(ctx, tx, name)
		if err != nil {
			return err
		}
		other, err := findTag(ctx, tx, newName)
		if err != nil && !errors.Is(err, errTagGone) {
			return err
		}
		if err == nil && other != id {
			if _, err := tx.Exec(ctx, `
				INSERT INTO card_tags (oracle_id, tag_id) SELECT oracle_id, $1 FROM card_tags WHERE tag_id = $2
				ON CONFLICT DO NOTHING`, id, other); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, "DELETE FROM tags WHERE id = $1", other); err != nil {
				return err
			}
		}
		_, err = tx.Exec(ctx, "UPDATE tags SET name = $2 WHERE id = $1", id, newName)
		return err
	})
}

func DeleteTag(ctx context.Context, db store.DB, name string) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		id, err := findTag(ctx, tx, name)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, "DELETE FROM tags WHERE id = $1", id)
		return err
	})
}

func findTag(ctx context.Context, tx pgx.Tx, name string) (int, error) {
	var id int
	err := tx.QueryRow(ctx, `SELECT id FROM tags WHERE lower(name) = lower($1::text COLLATE "C")`, name).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, errTagGone
	}
	return id, err
}

// createTags leaves existing tags alone, whatever case they are written in.
func createTags(ctx context.Context, tx pgx.Tx, names ...string) error {
	_, err := tx.Exec(ctx, "INSERT INTO tags (name) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING", names)
	return err
}

func dropUnusedTags(ctx context.Context, tx pgx.Tx) error {
	_, err := tx.Exec(ctx, "DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM card_tags)")
	return err
}
