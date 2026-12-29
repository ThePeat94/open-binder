package collections

import (
	"context"
	"maps"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

// stock holds the entries that a change touches. They change in memory and are written at the end in a few statements,
// because lists can have many thousand copies.
type stock struct {
	isCollection map[int]bool
	// entries by their copy without a quantity.
	entries map[Copy]*entryChange
	added   []*entryChange
	removed []int
}

type entryChange struct {
	id     int
	before int
	now    DatedCopy
}

func kindOf(copy Copy) Copy {
	copy.Quantity = 0
	return copy
}

func readStock(ctx context.Context, db store.DB, touched []Copy) (*stock, error) {
	isCollection, err := readKnown[int](ctx, db, "SELECT id FROM collections")
	if err != nil {
		return nil, err
	}
	collectionIDs, cardIDs := map[int]bool{}, map[string]bool{}
	for _, copy := range touched {
		collectionIDs[copy.CollectionID], cardIDs[copy.CardID] = true, true
	}
	rows, err := db.Query(ctx,
		"SELECT id, "+copyColumns+", added_at FROM entries WHERE collection_id = ANY ($1) AND card_id = ANY ($2)",
		slices.Collect(maps.Keys(collectionIDs)), slices.Collect(maps.Keys(cardIDs)))
	if err != nil {
		return nil, err
	}
	s := &stock{isCollection: isCollection, entries: map[Copy]*entryChange{}}
	for rows.Next() {
		entry := &entryChange{}
		now := &entry.now
		if err := rows.Scan(&entry.id, &now.CollectionID, &now.CardID, &now.Finish, &now.Language, &now.Condition,
			&now.Quantity, &now.AddedAt); err != nil {
			return nil, err
		}
		entry.before = now.Quantity
		s.entries[kindOf(now.Copy)] = entry
	}
	return s, rows.Err()
}

func readKnown[ID comparable](ctx context.Context, db store.DB, query string, args ...any) (map[ID]bool, error) {
	rows, err := db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	isKnown := map[ID]bool{}
	var id ID
	_, err = pgx.ForEachRow(rows, []any{&id}, func() error {
		isKnown[id] = true
		return nil
	})
	return isKnown, err
}

func (s *stock) quantityOf(copy Copy) int {
	if entry := s.entries[kindOf(copy)]; entry != nil {
		return entry.now.Quantity
	}
	return 0
}

// put lets copies that join equal ones get their date.
func (s *stock) put(copy DatedCopy) {
	kind := kindOf(copy.Copy)
	if entry := s.entries[kind]; entry != nil {
		entry.now.Quantity += copy.Quantity
		return
	}
	entry := &entryChange{now: copy}
	s.entries[kind] = entry
	s.added = append(s.added, entry)
}

// take answers which copies there were to take, and false when there were none.
func (s *stock) take(copy Copy) (DatedCopy, bool) {
	kind := kindOf(copy)
	entry := s.entries[kind]
	if entry == nil {
		return DatedCopy{}, false
	}
	taken := entry.now
	taken.Quantity = min(taken.Quantity, copy.Quantity)
	entry.now.Quantity -= taken.Quantity
	if entry.now.Quantity == 0 {
		delete(s.entries, kind)
		if entry.id != 0 {
			s.removed = append(s.removed, entry.id)
		}
	}
	return taken, true
}

func (s *stock) write(ctx context.Context, tx pgx.Tx) error {
	if len(s.removed) > 0 {
		if _, err := tx.Exec(ctx, "DELETE FROM entries WHERE id = ANY ($1)", s.removed); err != nil {
			return err
		}
	}
	var ids, quantities []int
	for _, entry := range s.entries {
		if entry.id != 0 && entry.now.Quantity != entry.before {
			ids, quantities = append(ids, entry.id), append(quantities, entry.now.Quantity)
		}
	}
	if len(ids) > 0 {
		if _, err := tx.Exec(ctx, `
			UPDATE entries SET quantity = changed.quantity
			FROM unnest($1::integer[], $2::integer[]) AS changed (id, quantity) WHERE entries.id = changed.id`,
			ids, quantities); err != nil {
			return err
		}
	}
	var added [][]any
	for _, entry := range s.added {
		if c := entry.now; c.Quantity > 0 {
			added = append(added,
				[]any{c.CollectionID, c.CardID, c.Finish, c.Language, c.Condition, c.Quantity, c.AddedAt.Time})
		}
	}
	if len(added) == 0 {
		return nil
	}
	columns := []string{"collection_id", "card_id", "finish", "language", "condition", "quantity", "added_at"}
	_, err := tx.CopyFrom(ctx, pgx.Identifier{"entries"}, columns, pgx.CopyFromRows(added))
	return err
}
