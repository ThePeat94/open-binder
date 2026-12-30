package collections_test

import (
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/collections"
)

// createBinder creates a collection that is a real binder, so that its new cards have to go to a place.
func (b *box) createBinder(name string) int {
	b.t.Helper()
	id := b.create(name)
	settings := binderBy("set", "number")
	settings.Sheets = 20
	if err := collections.SetUpBinder(b.t.Context(), b.db, id, settings); err != nil {
		b.t.Fatal(err)
	}
	return id
}

// toSort describes what still has to go to its place, for example "1 bolt foil 2 of 3".
func (b *box) toSort() []string {
	b.t.Helper()
	return b.texts(`
		SELECT concat_ws(' ', collection_id, lower(name), finish, to_sort, 'of', quantity)
		FROM entries JOIN cards ON cards.id = card_id WHERE to_sort > 0 ORDER BY collection_id, name, finish`)
}

func (b *box) markSorted(isSorted bool, copies ...collections.Copy) {
	b.t.Helper()
	if err := collections.MarkSorted(b.t.Context(), b.db, copies, isSorted); err != nil {
		b.t.Fatal(err)
	}
}

func TestNewCopiesHaveToBeSorted(t *testing.T) {
	b := newBox(t)
	binder, box := b.createBinder("Binder"), b.create("Box")
	for _, collection := range []int{binder, box, unsorted} {
		b.add(collection, b.bolt, 2)
	}
	equal(t, b.toSort(), []string{"1 lightning bolt nonfoil 2 of 2"})
	bolt, ring := copyOf(binder, b.bolt, 1), copyOf(binder, b.ring, 3)
	b.markSorted(true, bolt, ring)
	b.add(binder, b.ring, 3)
	equal(t, b.toSort(), []string{"1 lightning bolt nonfoil 1 of 2", "1 sol ring nonfoil 3 of 3"})
	b.markSorted(false, bolt, bolt)
	b.markSorted(true, ring)
	equal(t, b.toSort(), []string{"1 lightning bolt nonfoil 2 of 2"})

	counts := map[string]int{}
	list := func() map[string]int {
		for _, collection := range must(collections.List(t.Context(), b.db)) {
			counts[collection.Name] = collection.ToSort
		}
		return counts
	}
	equal(t, list(), map[string]int{"Binder": 2, "Box": 0, "Unsorted": 0})
	if err := collections.SetUpBinder(t.Context(), b.db, binder, binderBy("set")); err != nil {
		t.Fatal(err)
	}
	equal(t, list()["Binder"], 0)
}

func TestUndoAlsoBringsBackWhatHasToBeSorted(t *testing.T) {
	b := newBox(t)
	binder, other := b.createBinder("Binder"), b.createBinder("Other binder")
	b.add(binder, b.bolt, 4)
	b.markSorted(true, copyOf(binder, b.bolt, 3))
	before := b.toSort()
	equal(t, before, []string{"1 lightning bolt nonfoil 1 of 4"})

	b.add(binder, b.bolt, 2)
	b.remove(copyOf(binder, b.bolt, 2))
	equal(t, b.toSort(), before)

	moved := b.move(collections.Move{Copy: copyOf(binder, b.bolt, 2), To: other})
	equal(t, b.toSort(), []string{"2 lightning bolt nonfoil 2 of 2"})
	b.moveBack(moved)
	equal(t, b.toSort(), before)

	removed := b.remove(copyOf(binder, b.bolt, 4))
	if err := collections.RestoreCopies(t.Context(), b.db, removed); err != nil {
		t.Fatal(err)
	}
	equal(t, b.toSort(), before)

	for _, keepCards := range []bool{true, false} {
		deleted := b.deleteCollection(binder, keepCards)
		equal(t, len(b.toSort()), 0)
		if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
			t.Fatal(err)
		}
		equal(t, b.toSort(), before)
	}
}

func TestChangedEntriesKeepWhatHasToBeSorted(t *testing.T) {
	b := newBox(t)
	binder, other := b.createBinder("Binder"), b.createBinder("Other binder")
	id := b.add(binder, b.bolt, 3).ID
	b.markSorted(true, copyOf(binder, b.bolt, 1))
	update := func(patch collections.EntryPatch, want ...string) {
		t.Helper()
		must(collections.UpdateEntry(t.Context(), b.db, id, patch))
		if got := b.toSort(); !slices.Equal(got, want) {
			t.Errorf("got %v, want %v", got, want)
		}
	}
	update(collections.EntryPatch{Quantity: new(5)}, "1 lightning bolt nonfoil 2 of 5")
	update(collections.EntryPatch{Quantity: new(4)}, "1 lightning bolt nonfoil 1 of 4")
	update(collections.EntryPatch{Quantity: new(2)})
	b.markSorted(false, copyOf(binder, b.bolt, 1))
	update(collections.EntryPatch{Finish: new("foil"), Copies: new(1)}, "1 lightning bolt foil 1 of 1")
	update(collections.EntryPatch{Finish: new("foil")}, "1 lightning bolt foil 1 of 2")
	update(collections.EntryPatch{CollectionID: new(other), Copies: new(1)}, "2 lightning bolt foil 1 of 1")
	update(collections.EntryPatch{CollectionID: new(other)}, "2 lightning bolt foil 2 of 2")
	update(collections.EntryPatch{CollectionID: new(unsorted)})
}
