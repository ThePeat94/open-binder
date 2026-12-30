package collections

import (
	"context"
	"maps"
	"slices"
	"time"

	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

// stock holds the entries that a change touches. They change in memory and are written at the end in a few statements,
// because lists can have many thousand copies.
type stock struct {
	// sheets has every collection.
	sheets map[int]int
	// entries by their copy without a quantity.
	entries map[Copy]*entryChange
	added   []*entryChange
	removed []int
	// dated are the changes that count on the day of their date instead of today.
	dated []DatedCopy
}

type entryChange struct {
	id     int
	before DatedCopy
	now    DatedCopy
}

func kindOf(copy Copy) Copy {
	copy.Quantity = 0
	return copy
}

func readStock(ctx context.Context, db store.DB, touched []Copy) (*stock, error) {
	sheets, err := readSheets(ctx, db)
	if err != nil {
		return nil, err
	}
	collectionIDs, cardIDs := map[int]bool{}, map[string]bool{}
	for _, copy := range touched {
		collectionIDs[copy.CollectionID], cardIDs[copy.CardID] = true, true
	}
	rows, err := db.Query(ctx,
		"SELECT id, "+copyColumns+", added_at, to_sort FROM entries WHERE collection_id = ANY ($1) AND card_id = ANY ($2)",
		slices.Collect(maps.Keys(collectionIDs)), slices.Collect(maps.Keys(cardIDs)))
	if err != nil {
		return nil, err
	}
	s := &stock{sheets: sheets, entries: map[Copy]*entryChange{}}
	for rows.Next() {
		entry := &entryChange{}
		now := &entry.now
		if err := rows.Scan(&entry.id, &now.CollectionID, &now.CardID, &now.Finish, &now.Language, &now.Condition,
			&now.Quantity, &now.AddedAt, &now.ToSort); err != nil {
			return nil, err
		}
		entry.before = *now
		s.entries[kindOf(now.Copy)] = entry
	}
	return s, rows.Err()
}

// readSheets answers how many sheets the binder of every collection has. It is zero for those that are no real binder.
func readSheets(ctx context.Context, db store.DB) (map[int]int, error) {
	rows, err := db.Query(ctx, "SELECT id, "+binderSheets+" FROM collections")
	if err != nil {
		return nil, err
	}
	all := map[int]int{}
	var id, sheets int
	_, err = pgx.ForEachRow(rows, []any{&id, &sheets}, func() error {
		all[id] = sheets
		return nil
	})
	return all, err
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

// assertCollections fails when a collection is gone by now.
func (s *stock) assertCollections(copies ...Copy) error {
	for _, copy := range copies {
		if _, exists := s.sheets[copy.CollectionID]; !exists {
			return errCollectionGone
		}
	}
	return nil
}

// put lets copies that join equal ones get their date. Only the copies in a real binder have to go to a place.
func (s *stock) put(copy DatedCopy) {
	if s.sheets[copy.CollectionID] == 0 {
		copy.ToSort = 0
	}
	copy.ToSort = min(copy.ToSort, copy.Quantity)
	kind := kindOf(copy.Copy)
	if entry := s.entries[kind]; entry != nil {
		entry.now.Quantity += copy.Quantity
		entry.now.ToSort += copy.ToSort
		return
	}
	entry := &entryChange{now: copy}
	s.entries[kind] = entry
	s.added = append(s.added, entry)
}

// take answers which copies there were to take, and false when there were none. Those that are not in their place yet go
// first.
func (s *stock) take(copy Copy) (DatedCopy, bool) {
	kind := kindOf(copy)
	entry := s.entries[kind]
	if entry == nil {
		return DatedCopy{}, false
	}
	taken := entry.now
	taken.Quantity = min(taken.Quantity, copy.Quantity)
	taken.ToSort = min(taken.ToSort, taken.Quantity)
	entry.now.Quantity -= taken.Quantity
	entry.now.ToSort -= taken.ToSort
	if entry.now.Quantity == 0 {
		delete(s.entries, kind)
		if entry.id != 0 {
			s.removed = append(s.removed, entry.id)
		}
	}
	return taken, true
}

func (s *stock) markSorted(copy Copy, isSorted bool) {
	entry := s.entries[kindOf(copy)]
	if entry == nil {
		return
	}
	if isSorted {
		entry.now.ToSort = max(entry.now.ToSort-copy.Quantity, 0)
	} else {
		entry.now.ToSort = min(entry.now.ToSort+copy.Quantity, entry.now.Quantity)
	}
}

// putDated, takeDated and redate also change the history, as if the copies had been there since their date, never, or
// since another day.
func (s *stock) putDated(copy DatedCopy) {
	s.put(copy)
	s.dated = append(s.dated, copy)
}

func (s *stock) takeDated(copy DatedCopy) {
	taken, _ := s.take(copy.Copy)
	copy.Quantity = -taken.Quantity
	s.dated = append(s.dated, copy)
}

func (s *stock) redate(copy Copy, from, to store.Time) {
	entry := s.entries[kindOf(copy)]
	if entry == nil {
		return
	}
	entry.now.AddedAt = to
	copy.Quantity = min(copy.Quantity, entry.now.Quantity)
	after := DatedCopy{Copy: copy, AddedAt: to}
	copy.Quantity = -copy.Quantity
	s.dated = append(s.dated, DatedCopy{Copy: copy, AddedAt: from}, after)
}

func (s *stock) write(ctx context.Context, tx pgx.Tx) error {
	if len(s.removed) > 0 {
		if _, err := tx.Exec(ctx, "DELETE FROM entries WHERE id = ANY ($1)", s.removed); err != nil {
			return err
		}
	}
	var ids, quantities, toSort []int
	var dates []time.Time
	for _, entry := range s.entries {
		if entry.id != 0 && entry.now != entry.before {
			ids, quantities = append(ids, entry.id), append(quantities, entry.now.Quantity)
			dates, toSort = append(dates, entry.now.AddedAt.Time), append(toSort, entry.now.ToSort)
		}
	}
	if len(ids) > 0 {
		if _, err := tx.Exec(ctx, `
			UPDATE entries SET quantity = changed.quantity, added_at = changed.added_at, to_sort = changed.to_sort
			FROM unnest($1::integer[], $2::integer[], $3::timestamptz[], $4::integer[])
			  AS changed (id, quantity, added_at, to_sort)
			WHERE entries.id = changed.id`,
			ids, quantities, dates, toSort); err != nil {
			return err
		}
	}
	var added [][]any
	for _, entry := range s.added {
		if c := entry.now; c.Quantity > 0 {
			added = append(added,
				[]any{c.CollectionID, c.CardID, c.Finish, c.Language, c.Condition, c.Quantity, c.AddedAt.Time, c.ToSort})
		}
	}
	if len(added) > 0 {
		columns := []string{
			"collection_id", "card_id", "finish", "language", "condition", "quantity", "added_at", "to_sort",
		}
		if _, err := tx.CopyFrom(ctx, pgx.Identifier{"entries"}, columns, pgx.CopyFromRows(added)); err != nil {
			return err
		}
	}
	if len(s.dated) == 0 {
		return nil
	}
	return backdate(ctx, tx, s.dated)
}
