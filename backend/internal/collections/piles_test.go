package collections_test

import (
	"testing"

	"github.com/ThePeat94/open-binder/internal/collections"
	"github.com/jackc/pgx/v5/pgtype"
)

func pileID(number byte) pgtype.UUID { return pgtype.UUID{Bytes: [16]byte{number}, Valid: true} }

func (b *box) addPile(id pgtype.UUID, copies ...collections.Copy) {
	b.t.Helper()
	if err := collections.AddPile(b.t.Context(), b.db, id, copies); err != nil {
		b.t.Fatal(err)
	}
}

func (b *box) undoPile(id pgtype.UUID) {
	b.t.Helper()
	if err := collections.UndoPile(b.t.Context(), b.db, id); err != nil {
		b.t.Fatal(err)
	}
}

// quantities describes everything there is, for example "0 lightning bolt 3".
func (b *box) quantities() []string {
	b.t.Helper()
	return b.texts(`
		SELECT concat_ws(' ', collection_id, lower(name), quantity)
		FROM entries JOIN cards ON cards.id = card_id ORDER BY collection_id, name`)
}

func TestAPileCountsOnce(t *testing.T) {
	b := newBox(t)
	binder := b.create("Binder")
	b.add(binder, b.bolt, 4)
	copies := []collections.Copy{copyOf(binder, b.bolt, 2), copyOf(binder, b.ring, 1), copyOf(binder, b.bolt, 1)}
	b.addPile(pileID(1), copies...)
	b.addPile(pileID(1), copies...)
	equal(t, b.quantities(), []string{"1 lightning bolt 7", "1 sol ring 1"})
	b.addPile(pileID(2), copies...)
	equal(t, b.quantities(), []string{"1 lightning bolt 10", "1 sol ring 2"})
}

func TestUndoTakesOutExactlyThePile(t *testing.T) {
	b := newBox(t)
	b.add(unsorted, b.bolt, 4)
	b.addPile(pileID(1), copyOf(unsorted, b.bolt, 2), copyOf(unsorted, b.ring, 1))
	b.addPile(pileID(2), copyOf(unsorted, b.bolt, 3))
	b.undoPile(pileID(1))
	b.undoPile(pileID(1))
	equal(t, b.quantities(), []string{"0 lightning bolt 7"})
	b.addPile(pileID(1), copyOf(unsorted, b.bolt, 2), copyOf(unsorted, b.ring, 1))
	equal(t, b.quantities(), []string{"0 lightning bolt 7"})
	b.addPile(pileID(3), copyOf(unsorted, b.ring, 1))
	b.undoPile(pileID(4))
	equal(t, b.quantities(), []string{"0 lightning bolt 7", "0 sol ring 1"})
}

func TestARefusedPileCanBeSentAgain(t *testing.T) {
	b := newBox(t)
	copies := []collections.Copy{copyOf(unsorted, b.ring, 1), copyOf(1, b.bolt, 2)}
	fails(t, collections.AddPile(t.Context(), b.db, pileID(1), copies), "collectionGone")
	fails(t, collections.AddPile(t.Context(), b.db, pileID(1), []collections.Copy{copyOf(0, "gone", 1)}), "unknownCard")
	equal(t, len(b.quantities()), 0)
	b.create("Binder")
	b.addPile(pileID(1), copies...)
	equal(t, b.quantities(), []string{"0 sol ring 1", "1 lightning bolt 2"})
}

func TestForgetsPilesAfterAYear(t *testing.T) {
	b := newBox(t)
	for number := range byte(3) {
		b.addPile(pileID(number), copyOf(unsorted, b.ring, 1))
	}
	b.exec("UPDATE piles SET created_at = now() - interval '13 months' WHERE id = $1", pileID(0))
	b.exec("UPDATE piles SET created_at = now() - interval '11 months' WHERE id = $1", pileID(1))
	b.addPile(pileID(3), copyOf(unsorted, b.ring, 1))
	equal(t, b.texts("SELECT left(id::text, 8) FROM piles ORDER BY id"), []string{"01000000", "02000000", "03000000"})
	equal(t, b.quantities(), []string{"0 sol ring 4"})
}
