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
	// MaxBinderOrders is how many orders can follow each other.
	MaxBinderOrders = 3
)

// BinderSettings say how the cards of a collection are spread over the pages of a binder.
type BinderSettings struct {
	Columns int `json:"columns"`
	Rows    int `json:"rows"`
	// Order is for example by color, and within a color by price. The first one also makes the groups.
	Order []BinderOrder `json:"order"`
	// NewPages says that every group starts on a new page.
	NewPages bool `json:"newPages"`
	// EachCopy says that every copy has a pocket of its own. Otherwise equal ones share it.
	EachCopy bool `json:"eachCopy"`
}

type BinderOrder struct {
	By   string `json:"by"`
	Desc bool   `json:"desc"`
}

type Binder struct {
	BinderSettings
	Entries []ListedEntry `json:"entries"`
}

func usualBinder() BinderSettings {
	return BinderSettings{Columns: 3, Rows: 3, Order: []BinderOrder{{By: "color"}, {By: "cmc"}, {By: "name"}}, NewPages: true}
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
	return &Binder{settings, entries}, err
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
