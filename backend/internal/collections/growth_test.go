package collections_test

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
)

// growth names the days on which the number of cards changed, for example "10 days ago 3, today 5".
func (b *box) growth(collection *int) string {
	b.t.Helper()
	growth := must(collections.ReadGrowth(b.t.Context(), b.db, collection))
	var changes []string
	today := time.Now().UTC().Truncate(24 * time.Hour)
	for index, day := range growth.Days {
		ago := int(today.Sub(must(time.Parse(time.DateOnly, day))).Hours() / 24)
		if ago != len(growth.Days)-1-index {
			b.t.Errorf("%s is in the wrong place of %v", day, growth.Days)
		}
		switch {
		case index == 0:
			equal(b.t, growth.Cards[0], 0)
		case growth.Cards[index] == growth.Cards[index-1]:
		case ago == 0:
			changes = append(changes, fmt.Sprint("today ", growth.Cards[index]))
		default:
			changes = append(changes, fmt.Sprint(ago, " days ago ", growth.Cards[index]))
		}
	}
	return strings.Join(changes, ", ")
}

// wait lets everything so far have happened this many days earlier.
func (b *box) wait(days int) {
	b.t.Helper()
	b.exec("UPDATE entries SET added_at = added_at - $1 * interval '1 day'", days)
	// Not in one step, because a day must not meet the next one.
	b.exec("UPDATE collection_days SET day = day - 10000 - $1::integer", days)
	b.exec("UPDATE collection_days SET day = day + 10000")
}

func (b *box) undoImport(result *collections.ListResult) {
	b.t.Helper()
	if err := collections.UndoImport(b.t.Context(), b.db, *result); err != nil {
		b.t.Fatal(err)
	}
}

func TestGrowthWithoutCards(t *testing.T) {
	b := newBox(t)
	equal(t, must(collections.ReadGrowth(t.Context(), b.db, nil)), collections.Growth{Days: []string{}, Cards: []int{}})
}

func TestGrowthCountsOnTheDayOfTheChange(t *testing.T) {
	b := newBox(t)
	change := func(id int, patch collections.EntryPatch) {
		t.Helper()
		must(collections.UpdateEntry(t.Context(), b.db, id, patch))
	}
	bolts := b.add(unsorted, b.bolt, 2).ID
	b.wait(10)
	b.add(unsorted, b.bolt, 3)
	b.wait(10)
	b.remove(copyOf(unsorted, b.bolt, 1))
	b.wait(10)
	change(bolts, collections.EntryPatch{Quantity: new(9)})
	change(bolts, collections.EntryPatch{Language: new("de")})
	change(bolts, collections.EntryPatch{Language: new("fr"), Copies: new(2)})
	b.wait(10)
	change(bolts, collections.EntryPatch{Quantity: new(0)})
	b.wait(10)
	french := must(collections.SearchEntries(t.Context(), b.db, collections.EntrySearch{Sort: "added", Limit: 9})).Entries
	if err := collections.DeleteEntry(t.Context(), b.db, french[0].ID); err != nil {
		t.Fatal(err)
	}
	equal(t, b.growth(nil), "50 days ago 2, 40 days ago 5, 30 days ago 4, 20 days ago 9, 10 days ago 2, today 0")
}

func TestGrowthWhenCardsMove(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	bolts := b.add(unsorted, b.bolt, 5).ID
	b.add(box, b.bolt, 1)
	b.wait(10)
	b.move(collections.Move{Copy: copyOf(unsorted, b.bolt, 2), To: box})
	b.wait(10)
	must(collections.UpdateEntry(t.Context(), b.db, bolts, collections.EntryPatch{CollectionID: &box}))
	equal(t, b.growth(nil), "20 days ago 6")
	equal(t, b.growth(new(unsorted)), "20 days ago 5, 10 days ago 3, today 0")
	equal(t, b.growth(&box), "20 days ago 1, 10 days ago 3, today 6")
}

func TestGrowthOfDeletedCollections(t *testing.T) {
	b := newBox(t)
	kept, dropped := b.create("Kept"), b.create("Dropped")
	b.add(kept, b.bolt, 2)
	b.add(dropped, b.ring, 5)
	b.wait(10)
	b.deleteCollection(kept, true)
	b.deleteCollection(dropped, false)
	equal(t, b.growth(nil), "10 days ago 7, today 2")
	equal(t, b.growth(new(unsorted)), "today 2")
	next := b.create("Next")
	equal(t, b.growth(&next), "")
}

func TestUndoLeavesNoTraceInTheGrowth(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 3)
	b.add(unsorted, b.ring, 2)
	b.wait(10)
	restore := func(deleted collections.Deleted) {
		t.Helper()
		if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
			t.Fatal(err)
		}
	}
	file := manaBox(manaBoxRow{"Box", "binder", b.bolt, 5, false}, manaBoxRow{"New", "binder", b.elf, 1, false})
	for name, change := range map[string]func(){
		"add": func() {
			b.add(box, b.bolt, 1)
			b.remove(copyOf(box, b.bolt, 1))
		},
		"remove": func() {
			removed := b.remove(copyOf(box, b.bolt, 2), copyOf(unsorted, b.ring, 2))
			if err := collections.RestoreCopies(t.Context(), b.db, removed); err != nil {
				t.Fatal(err)
			}
		},
		"move":            func() { b.moveBack(b.move(collections.Move{Copy: copyOf(box, b.bolt, 2), To: unsorted})) },
		"delete":          func() { restore(b.deleteCollection(box, false)) },
		"delete and keep": func() { restore(b.deleteCollection(box, true)) },
		"import":          func() { b.undoImport(b.importList(onlyMissing(file))) },
		"import a list":   func() { b.undoImport(b.importList(into("Box", "3 Sol Ring"))) },
	} {
		t.Run(name, func(t *testing.T) {
			b.t = t
			change()
			equal(t, b.growth(nil), "10 days ago 5")
			equal(t, b.growth(&box), "10 days ago 3")
			equal(t, b.growth(new(unsorted)), "10 days ago 2")
		})
	}
}
