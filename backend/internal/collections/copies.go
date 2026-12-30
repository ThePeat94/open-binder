package collections

import (
	"context"
	"slices"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

var Conditions = []string{"mint", "near_mint", "excellent", "good", "light_played", "played", "poor"}

const copyColumns = `entries.collection_id, entries.card_id, entries.finish, entries.language, entries.condition,
	entries.quantity`

// MaxQuantity is the limit for one change. An entry can have more when equal copies come together.
const MaxQuantity = 9999

// Copy are equal copies in one collection. Lists are changed with these and not with the IDs of the entries, because
// another device may have changed an entry in the meantime.
type Copy struct {
	CollectionID int    `json:"collectionId"`
	CardID       string `json:"cardId"`
	Finish       string `json:"finish"`
	Language     string `json:"language"`
	Condition    string `json:"condition"`
	Quantity     int    `json:"quantity"`
}

// PlainCopy is unsorted and has what is true for most cards.
func PlainCopy(cardID string) Copy {
	return Copy{Unsorted, cardID, "nonfoil", "en", "near_mint", 1}
}

type DatedCopy struct {
	Copy
	AddedAt store.Time `json:"addedAt"`
	// ToSort is how many of the copies still have to go to their place in the binder.
	ToSort int `json:"toSort,omitempty"`
}

// Move takes copies to another collection. They keep their date. For moving them back, AddedAt and ToSort have what was
// there before.
type Move struct {
	Copy
	To      int         `json:"to"`
	AddedAt *store.Time `json:"addedAt"`
	ToSort  int         `json:"toSort,omitempty"`
}

// movedTo answers the copies in another collection, where they still have to go to their place.
func (c DatedCopy) movedTo(collection int) DatedCopy {
	if c.CollectionID != collection {
		c.CollectionID, c.ToSort = collection, c.Quantity
	}
	return c
}

func inCollection(copies []DatedCopy, id int) []DatedCopy {
	changed := make([]DatedCopy, len(copies))
	for index, copy := range copies {
		copy.CollectionID = id
		changed[index] = copy
	}
	return changed
}

func withoutDates(copies []DatedCopy) []Copy {
	plain := make([]Copy, len(copies))
	for index, copy := range copies {
		plain[index] = copy.Copy
	}
	return plain
}

// ListCopies answers everything that matches a search, for changing it all at once.
func ListCopies(ctx context.Context, db store.DB, collection *int, search string) ([]Copy, error) {
	condition, args := entryCondition(collection, search)
	rows, err := db.Query(ctx, "SELECT "+copyColumns+" FROM "+entryTables+" WHERE "+condition+" ORDER BY entries.id", args)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Copy])
}

// AddCopies adds all of them or none.
func AddCopies(ctx context.Context, db store.DB, copies []Copy) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error { return addCopies(ctx, tx, copies) })
}

func addCopies(ctx context.Context, tx pgx.Tx, copies []Copy) error {
	cardIDs := make([]string, len(copies))
	for index, copy := range copies {
		cardIDs[index] = copy.CardID
	}
	isCard, err := readKnown[string](ctx, tx, "SELECT id FROM cards WHERE id = ANY ($1)", cardIDs)
	if err != nil {
		return err
	}
	stock, err := readStock(ctx, tx, copies)
	if err != nil {
		return err
	}
	now := store.Time{Time: time.Now().Truncate(time.Millisecond)}
	for _, copy := range copies {
		if !isCard[copy.CardID] {
			return apperr.NotFound("unknownCard")
		}
		if err := stock.assertCollections(copy); err != nil {
			return err
		}
		stock.put(DatedCopy{Copy: copy, AddedAt: now, ToSort: copy.Quantity})
	}
	return stock.write(ctx, tx)
}

// RemoveCopies takes out what is still there and answers it, so that exactly this can be put back.
func RemoveCopies(ctx context.Context, db store.DB, copies []Copy) ([]DatedCopy, error) {
	var removed []DatedCopy
	err := store.Change(ctx, db, func(tx pgx.Tx) (err error) {
		removed, err = removeCopies(ctx, tx, copies)
		return err
	})
	return removed, err
}

func removeCopies(ctx context.Context, tx pgx.Tx, copies []Copy) ([]DatedCopy, error) {
	stock, err := readStock(ctx, tx, copies)
	if err != nil {
		return nil, err
	}
	removed := []DatedCopy{}
	for _, copy := range copies {
		if taken, ok := stock.take(copy); ok {
			removed = append(removed, taken)
		}
	}
	return removed, stock.write(ctx, tx)
}

func RestoreCopies(ctx context.Context, db store.DB, copies []DatedCopy) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error { return putCopies(ctx, tx, copies) })
}

func putCopies(ctx context.Context, tx pgx.Tx, copies []DatedCopy) error {
	touched := withoutDates(copies)
	stock, err := readStock(ctx, tx, touched)
	if err != nil {
		return err
	}
	if err := stock.assertCollections(touched...); err != nil {
		return err
	}
	for _, copy := range copies {
		stock.put(copy)
	}
	return stock.write(ctx, tx)
}

// MoveCopies moves what is still there and answers it, so that exactly this can be moved back.
func MoveCopies(ctx context.Context, db store.DB, moves []Move) ([]Move, error) {
	var moved []Move
	err := store.Change(ctx, db, func(tx pgx.Tx) (err error) {
		moved, err = moveCopies(ctx, tx, moves)
		return err
	})
	return moved, err
}

// MoveAll moves everything from one collection to another.
func MoveAll(ctx context.Context, db store.DB, from, to int) ([]Move, error) {
	var moved []Move
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		copies, err := readCopies(ctx, tx, from)
		if err != nil {
			return err
		}
		moves := make([]Move, len(copies))
		for index, copy := range copies {
			moves[index] = Move{Copy: copy.Copy, To: to}
		}
		moved, err = moveCopies(ctx, tx, moves)
		return err
	})
	return moved, err
}

func moveCopies(ctx context.Context, tx pgx.Tx, moves []Move) ([]Move, error) {
	var sources, targets []Copy
	for _, move := range moves {
		target := move.Copy
		target.CollectionID = move.To
		sources, targets = append(sources, move.Copy), append(targets, target)
	}
	stock, err := readStock(ctx, tx, slices.Concat(sources, targets))
	if err != nil {
		return nil, err
	}
	if err := stock.assertCollections(targets...); err != nil {
		return nil, err
	}
	moved := []Move{}
	for _, move := range moves {
		taken, ok := stock.take(move.Copy)
		if !ok {
			continue
		}
		moved = append(moved, Move{Copy: taken.Copy, To: move.To, AddedAt: &taken.AddedAt, ToSort: taken.ToSort})
		target := taken.movedTo(move.To)
		if move.AddedAt != nil {
			target.AddedAt, target.ToSort = *move.AddedAt, move.ToSort
		}
		stock.put(target)
	}
	return moved, stock.write(ctx, tx)
}

// MarkSorted notes that copies have come to their place in the binder, or that they are not there yet.
func MarkSorted(ctx context.Context, db store.DB, copies []Copy, isSorted bool) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		stock, err := readStock(ctx, tx, copies)
		if err != nil {
			return err
		}
		for _, copy := range copies {
			stock.markSorted(copy, isSorted)
		}
		return stock.write(ctx, tx)
	})
}

func readCopies(ctx context.Context, tx pgx.Tx, collection int) ([]DatedCopy, error) {
	rows, err := tx.Query(ctx, "SELECT "+copyColumns+`, entries.added_at, entries.to_sort FROM entries
		WHERE collection_id = $1 ORDER BY id`, collection)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[DatedCopy])
}
