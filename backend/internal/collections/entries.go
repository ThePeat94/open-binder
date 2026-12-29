package collections

import (
	"context"
	"errors"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

const (
	entryPrice = `CASE entries.finish
		WHEN 'foil' THEN cards.eur_foil WHEN 'etched' THEN cards.eur_etched ELSE cards.eur END`
	// entryValue has a decimal type, so that sums do not end in 0.0000000001.
	entryValue   = "entries.quantity * (" + entryPrice + ")::numeric"
	entryColumns = "entries.id, " + copyColumns + ", collections.name, " + entryPrice
	entryTables  = `entries JOIN collections ON collections.id = entries.collection_id
		JOIN cards ON cards.id = entries.card_id`
)

var errEntryGone = apperr.NotFound("entryGone")

type Entry struct {
	ID int `json:"id"`
	Copy
	CollectionName string   `json:"collectionName"`
	Price          *float64 `json:"price"`
}

// EntryPatch changes only the fields that are set.
type EntryPatch struct {
	CollectionID *int
	Finish       *string
	Language     *string
	Condition    *string
	// Quantity removes the entry when it is zero.
	Quantity *int
	// Copies is how many of the copies change. Without it all of them do.
	Copies *int
}

type EntrySearch struct {
	Collection *int
	Text       string
	Sort       string
	Desc       bool
	Offset     int
	Limit      int
}

type EntryPage struct {
	// Total is the number of entries, while Cards counts every copy.
	Total int     `json:"total"`
	Cards int     `json:"cards"`
	Value float64 `json:"value"`
	Sort  string  `json:"sort"`
	// Groups has the number of cards of each group in the whole list. It is empty when the order does not make groups.
	Groups  map[string]int `json:"groups"`
	Entries []ListedEntry  `json:"entries"`
}

type ListedEntry struct {
	Entry
	CollectionColor string        `json:"collectionColor"`
	Group           *string       `json:"group"`
	Card            cards.Summary `json:"card" db:"-"`
}

func entryCondition(collection *int, search string) (string, pgx.NamedArgs) {
	condition, args := cards.Condition("include:extras "+search, true)
	if collection != nil {
		condition += " AND entries.collection_id = @collection"
		args["collection"] = *collection
	}
	return condition, args
}

func SearchEntries(ctx context.Context, db store.DB, search EntrySearch) (*EntryPage, error) {
	from, args := entryCondition(search.Collection, search.Text)
	from = " FROM " + entryTables + " WHERE " + from
	order := entryOrders[search.Sort]
	page := &EntryPage{Sort: search.Sort, Groups: map[string]int{}}
	rows, err := db.Query(ctx, "SELECT "+order.group+`, count(*), coalesce(sum(entries.quantity), 0),
		coalesce(sum(`+entryValue+"), 0)::float8"+from+" GROUP BY ROLLUP (1)", args)
	if err != nil {
		return nil, err
	}
	var group *string
	var total, count int
	var value float64
	if _, err := pgx.ForEachRow(rows, []any{&group, &total, &count, &value}, func() error {
		if group != nil {
			page.Groups[*group] = count
		} else {
			page.Total, page.Cards, page.Value = total, count, value
		}
		return nil
	}); err != nil {
		return nil, err
	}

	args["limit"], args["offset"] = search.Limit, search.Offset
	rows, err = db.Query(ctx, "SELECT "+entryColumns+", collections.color, "+order.group+from+
		" ORDER BY "+order.by(search.Desc)+", entries.id LIMIT @limit OFFSET @offset", args)
	if err != nil {
		return nil, err
	}
	if page.Entries, err = pgx.CollectRows(rows, pgx.RowToStructByPos[ListedEntry]); err != nil {
		return nil, err
	}
	cardIDs := make([]string, len(page.Entries))
	for index, entry := range page.Entries {
		cardIDs[index] = entry.CardID
	}
	summaries, err := cards.ReadSummaries(ctx, db, cardIDs)
	for index := range page.Entries {
		page.Entries[index].Card = summaries[page.Entries[index].CardID]
	}
	return page, err
}

// CardEntries answers all entries with a printing of this card.
func CardEntries(ctx context.Context, db store.DB, oracleID string) ([]Entry, error) {
	rows, err := db.Query(ctx, "SELECT "+entryColumns+" FROM "+entryTables+`
		WHERE cards.oracle_id = $1 ORDER BY lower(collections.name), cards.released_at DESC, entries.id`, oracleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Entry])
}

func readEntry(ctx context.Context, tx pgx.Tx, condition string, args ...any) (*Entry, error) {
	rows, err := tx.Query(ctx, "SELECT "+entryColumns+" FROM "+entryTables+" WHERE "+condition, args...)
	if err != nil {
		return nil, err
	}
	entry, err := pgx.CollectExactlyOneRow(rows, pgx.RowToAddrOfStructByPos[Entry])
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errEntryGone
	}
	return entry, err
}

const isKind = `entries.collection_id = $1 AND entries.card_id = $2 AND entries.finish = $3 AND entries.language = $4
	AND entries.condition = $5`

// AddEntry answers the entry with all equal copies.
func AddEntry(ctx context.Context, db store.DB, copy Copy) (*Entry, error) {
	var entry *Entry
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		err := addCopies(ctx, tx, []Copy{copy})
		if err != nil {
			return err
		}
		entry, err = readEntry(ctx, tx, isKind, copy.CollectionID, copy.CardID, copy.Finish, copy.Language, copy.Condition)
		return err
	})
	return entry, err
}

// First is the collection for cards when nobody chose one.
func First(ctx context.Context, db store.DB) (int, error) {
	var id int
	err := db.QueryRow(ctx, "SELECT id FROM collections ORDER BY id = $1, id LIMIT 1", Unsorted).Scan(&id)
	return id, err
}

// UpdateEntry merges into an existing entry when the change makes both equal. It answers the entry with the copies that
// are left, or nil when it is gone.
func UpdateEntry(ctx context.Context, db store.DB, id int, patch EntryPatch) (*Entry, error) {
	var entry *Entry
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		current, err := readEntry(ctx, tx, "entries.id = $1", id)
		if err != nil {
			return err
		}
		if patch.Quantity != nil && *patch.Quantity == 0 {
			return DeleteEntry(ctx, tx, id)
		}
		changed := patch.applyTo(current.Copy)
		if patch.Copies != nil && *patch.Copies < current.Quantity {
			err = changeSome(ctx, tx, current.Copy, changed, *patch.Copies)
		} else {
			err = changeAll(ctx, tx, id, changed)
		}
		if err != nil {
			return err
		}
		entry, err = readEntry(ctx, tx, "entries.id = $1", id)
		return err
	})
	return entry, err
}

func (p EntryPatch) applyTo(copy Copy) Copy {
	for _, field := range []struct {
		value  *string
		target *string
	}{{p.Finish, &copy.Finish}, {p.Language, &copy.Language}, {p.Condition, &copy.Condition}} {
		if field.value != nil {
			*field.target = *field.value
		}
	}
	for _, field := range []struct {
		value  *int
		target *int
	}{{p.CollectionID, &copy.CollectionID}, {p.Quantity, &copy.Quantity}} {
		if field.value != nil {
			*field.target = *field.value
		}
	}
	return copy
}

func changeSome(ctx context.Context, tx pgx.Tx, current, changed Copy, quantity int) error {
	stock, err := readStock(ctx, tx, []Copy{current, changed})
	if err != nil {
		return err
	}
	if !stock.isCollection[changed.CollectionID] {
		return errCollectionGone
	}
	current.Quantity, changed.Quantity = quantity, quantity
	taken, _ := stock.take(current)
	stock.put(DatedCopy{Copy: changed, AddedAt: taken.AddedAt})
	return stock.write(ctx, tx)
}

func changeAll(ctx context.Context, tx pgx.Tx, id int, changed Copy) error {
	isCollection, err := readKnown[int](ctx, tx, "SELECT id FROM collections")
	if err != nil {
		return err
	}
	if !isCollection[changed.CollectionID] {
		return errCollectionGone
	}
	kind := []any{changed.CollectionID, changed.CardID, changed.Finish, changed.Language, changed.Condition, id}
	var joined int
	err = tx.QueryRow(ctx, "DELETE FROM entries WHERE "+isKind+" AND id <> $6 RETURNING quantity", kind...).Scan(&joined)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	_, err = tx.Exec(ctx, `
		UPDATE entries SET collection_id = $1, card_id = $2, finish = $3, language = $4, condition = $5, quantity = $7
		WHERE id = $6`, append(kind, changed.Quantity+joined)...)
	return err
}

func DeleteEntry(ctx context.Context, db store.DB, id int) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		deleted, err := tx.Exec(ctx, "DELETE FROM entries WHERE id = $1", id)
		if err == nil && deleted.RowsAffected() == 0 {
			return errEntryGone
		}
		return err
	})
}
