package collections_test

import (
	"reflect"
	"testing"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/collections"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// box is a database with the sample cards. The names are IDs of printings.
type box struct {
	t                                          *testing.T
	db                                         *pgxpool.Pool
	alphaBolt, bolt, limDul, elf, ring, delver string
}

func newBox(t *testing.T) *box {
	t.Helper()
	db := storetest.New(t)
	sample := cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	return &box{
		t: t, db: db,
		alphaBolt: sample[cardtest.AlphaBolt].ID, bolt: sample[cardtest.Bolt].ID, limDul: sample[cardtest.LimDul].ID,
		elf: sample[cardtest.Elf].ID, ring: sample[cardtest.Ring].ID, delver: sample[cardtest.Delver].ID,
	}
}

func equal[T any](t *testing.T, got, want T) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
}

func fails(t *testing.T, err error, id string) {
	t.Helper()
	if known, ok := apperr.As(err); !ok || known.Message.ID != id {
		t.Errorf("got the error %v, want %s", err, id)
	}
}

func must[T any](value T, err error) T {
	if err != nil {
		panic(err)
	}
	return value
}

func (b *box) insert(added ...cards.ScryfallCard) {
	b.t.Helper()
	cardtest.Insert(b.t, b.db, added...)
}

func (b *box) exec(query string, args ...any) {
	b.t.Helper()
	if _, err := b.db.Exec(b.t.Context(), query, args...); err != nil {
		b.t.Fatal(err)
	}
}

// texts answers the first column of a query.
func (b *box) texts(query string, args ...any) []string {
	b.t.Helper()
	rows := must(b.db.Query(b.t.Context(), query, args...))
	return must(pgx.CollectRows(rows, pgx.RowTo[string]))
}

func (b *box) create(name string) int {
	b.t.Helper()
	return must(collections.Create(b.t.Context(), b.db, name, "")).ID
}

// add puts plain copies into a collection, after change has said what is different about them.
func (b *box) add(
	collection int, cardID string, quantity int, change ...func(copy *collections.Copy),
) *collections.Entry {
	b.t.Helper()
	copy := collections.PlainCopy(cardID)
	copy.CollectionID, copy.Quantity = collection, quantity
	for _, change := range change {
		change(&copy)
	}
	return must(collections.AddEntry(b.t.Context(), b.db, copy))
}

func foil(copy *collections.Copy) { copy.Finish = "foil" }

// entries describes everything there is, for example "0 bolt nonfoil en near_mint 3".
func (b *box) entries() []string {
	b.t.Helper()
	return b.texts(`
		SELECT concat_ws(' ', collection_id, lower(split_part(name, ' // ', 1)), finish, language, condition, quantity,
		  to_char(added_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'))
		FROM entries JOIN cards ON cards.id = card_id ORDER BY collection_id, name, finish, language`)
}

func (b *box) copies(collection *int, search string) []collections.Copy {
	b.t.Helper()
	return must(collections.ListCopies(b.t.Context(), b.db, collection, search))
}

// sizes are the names of all collections with their number of cards.
func (b *box) sizes() map[string]int {
	b.t.Helper()
	sizes := map[string]int{}
	for _, collection := range must(collections.List(b.t.Context(), b.db)) {
		sizes[collection.Name] = collection.Cards
	}
	return sizes
}
