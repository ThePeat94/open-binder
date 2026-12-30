package collections

import (
	"context"
	"errors"
	"strings"

	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

const (
	// MaxPockets is for one row and for one column of a page.
	MaxPockets = 6
	// MaxSheets is for one binder.
	MaxSheets = 100
	// MaxBinderOrders is how many orders can follow each other.
	MaxBinderOrders = 3
)

// BinderSettings say how the cards of a collection are spread over the pages of a binder.
type BinderSettings struct {
	Columns int `json:"columns"`
	Rows    int `json:"rows"`
	// Sheets is how many a binder has, each with a page on both sides. After them the next binder begins. Zero is a
	// binder that is as thick as necessary.
	Sheets int `json:"sheets"`
	// Order is for example by color, and within a color by price. The first one also makes the groups.
	Order []BinderOrder `json:"order"`
	// NewPages says that every group starts on a new page.
	NewPages bool `json:"newPages"`
	// EachCopy says that every copy has a pocket of its own. Otherwise only the best one of each card is in the binder.
	EachCopy bool `json:"eachCopy"`
	// Gaps says that missing cards keep their pocket free. It only counts in the order of the numbers.
	Gaps bool `json:"gaps"`
	// EmptyPages says that the gaps also fill pages on which every card is missing.
	EmptyPages bool `json:"emptyPages"`
}

// binderSheets is zero for a collection whose binder is not set up.
const binderSheets = `coalesce(
	(SELECT (settings ->> 'sheets')::integer FROM binders WHERE collection_id = collections.id), 0)`

type BinderOrder struct {
	By   string `json:"by"`
	Desc bool   `json:"desc"`
}

type Binder struct {
	BinderSettings
	Entries []ListedEntry `json:"entries"`
	// Sets has every set in the binder by its code.
	Sets map[string]BinderSet `json:"sets"`
}

type BinderSet struct {
	Cards int `json:"cards"`
	// Places has the cards in the binder by their ID. The card with the lowest number of the set has place 1.
	Places map[string]int `json:"places"`
}

func usualBinder() BinderSettings {
	return BinderSettings{Columns: 3, Rows: 3, Order: []BinderOrder{{By: "set"}, {By: "number"}}, NewPages: true, Gaps: true}
}

func ReadBinder(ctx context.Context, db store.DB, collection int) (*Binder, error) {
	if err := assertIsBinder(ctx, db, collection); err != nil {
		return nil, err
	}
	settings := usualBinder()
	err := db.QueryRow(ctx, "SELECT settings FROM binders WHERE collection_id = $1", collection).Scan(&settings)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	entries, err := listEntries(ctx, db, entryOrders[settings.Order[0].By].group,
		"entries.collection_id = @collection ORDER BY "+orderBinder(settings.Order),
		pgx.NamedArgs{"collection": collection})
	if err != nil {
		return nil, err
	}
	sets, err := readBinderSets(ctx, db, collection)
	return &Binder{settings, entries, sets}, err
}

func readBinderSets(ctx context.Context, db store.DB, collection int) (map[string]BinderSet, error) {
	rows, err := db.Query(ctx, `
		WITH owned AS (
		  SELECT DISTINCT cards.id, cards.set_code FROM entries JOIN cards ON cards.id = entries.card_id
		  WHERE entries.collection_id = $1
		), placed AS (
		  SELECT id, set_code, count(*) OVER (PARTITION BY set_code) AS cards,
		    row_number() OVER (PARTITION BY set_code ORDER BY `+byNumber+`, id) AS place
		  FROM cards WHERE set_code IN (SELECT set_code FROM owned)
		)
		SELECT set_code, cards, id, place FROM placed JOIN owned USING (id, set_code)`, collection)
	if err != nil {
		return nil, err
	}
	sets := map[string]BinderSet{}
	var code, id string
	var cards, place int
	_, err = pgx.ForEachRow(rows, []any{&code, &cards, &id, &place}, func() error {
		if _, isKnown := sets[code]; !isKnown {
			sets[code] = BinderSet{cards, map[string]int{}}
		}
		sets[code].Places[id] = place
		return nil
	})
	return sets, err
}

func SetUpBinder(ctx context.Context, db store.DB, collection int, settings BinderSettings) error {
	if err := assertIsBinder(ctx, db, collection); err != nil {
		return err
	}
	_, err := db.Exec(ctx, `INSERT INTO binders (collection_id, settings) VALUES ($1, $2)
		ON CONFLICT (collection_id) DO UPDATE SET settings = excluded.settings`, collection, settings)
	return err
}

func assertIsBinder(ctx context.Context, db store.DB, collection int) error {
	if collection == Unsorted {
		return errUnsortedIsFixed
	}
	var exists bool
	err := db.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM collections WHERE id = $1)", collection).Scan(&exists)
	if err == nil && !exists {
		return errCollectionGone
	}
	return err
}

func orderBinder(orders []BinderOrder) string {
	var columns []string
	for _, order := range orders {
		columns = append(columns, entryOrders[order.By].column+direction(order.Desc))
		if order.By == "set" {
			// Several sets can come out on the same day.
			columns = append(columns, "cards.set_code")
		}
	}
	last := entryOrders[orders[len(orders)-1].By]
	return strings.Join(append(columns, last.then, byNumber, "entries.id"), ", ")
}
