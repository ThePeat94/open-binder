package collections_test

import (
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
)

func names(all []collections.Collection) []string {
	found := make([]string, len(all))
	for index, collection := range all {
		found[index] = collection.Name
	}
	return found
}

func TestListCollections(t *testing.T) {
	b := newBox(t)
	b.add(collections.Unsorted, b.bolt, 3)
	id := b.create("Zinnkiste")
	b.add(must(collections.First(t.Context(), b.db)), b.bolt, 1)

	found := must(collections.List(t.Context(), b.db))
	equal(t, names(found), []string{"Zinnkiste", "Unsorted"})
	equal(t, []int{found[0].ID, found[1].ID}, []int{id, collections.Unsorted})
	equal(t, []int{found[0].Cards, found[0].Prints, found[1].Cards, found[1].Prints}, []int{1, 1, 3, 1})
	equal(t, []float64{found[0].Value, found[1].Value}, []float64{0.89, 2.67})
}

func TestFirstWithoutCollections(t *testing.T) {
	b := newBox(t)
	equal(t, must(collections.First(t.Context(), b.db)), collections.Unsorted)
}

func TestUnsortedStaysAsItIs(t *testing.T) {
	b := newBox(t)
	b.add(collections.Unsorted, b.bolt, 1)
	err := collections.Update(t.Context(), b.db, collections.Unsorted, collections.Patch{Name: new("Box")})
	fails(t, err, "unsortedIsFixed")
	_, err = collections.Delete(t.Context(), b.db, collections.Unsorted, true)
	fails(t, err, "unsortedIsFixed")
	_, err = collections.Create(t.Context(), b.db, "unsorted", "")
	fails(t, err, "collectionExists")
	equal(t, b.sizes(), map[string]int{"Unsorted": 1})
}

func TestNamesAreUnique(t *testing.T) {
	b := newBox(t)
	binder := b.create("Binder")
	b.create("Box")
	_, err := collections.Create(t.Context(), b.db, "binder", "")
	fails(t, err, "collectionExists")
	equal(t, err.Error(), `collectionExists {"name":"binder"}`)
	fails(t, collections.Update(t.Context(), b.db, binder, collections.Patch{Name: new("Box")}), "collectionExists")
	if err := collections.Update(t.Context(), b.db, binder, collections.Patch{Name: new("BINDER")}); err != nil {
		t.Error(err)
	}
	equal(t, names(must(collections.List(t.Context(), b.db))), []string{"BINDER", "Box", "Unsorted"})
}

func TestColorOfNewCollections(t *testing.T) {
	b := newBox(t)
	create := func(name, color string) collections.Collection {
		return *must(collections.Create(t.Context(), b.db, name, color))
	}
	first, second := create("Binder", ""), create("Box", "")
	equal(t, []string{first.Color, second.Color}, []string{"teal", "amber"})
	if err := collections.Update(t.Context(), b.db, first.ID, collections.Patch{Color: new("blue")}); err != nil {
		t.Fatal(err)
	}
	equal(t, create("Case", "").Color, "teal")
	equal(t, create("Tin", "pink").Color, "pink")
}

func TestCover(t *testing.T) {
	b := newBox(t)
	created := must(collections.Create(t.Context(), b.db, "Box", ""))
	equal(t, created.Cover, nil)
	b.add(created.ID, b.delver, 1)
	b.add(created.ID, b.bolt, 1, foil)

	update := func(patch collections.Patch) collections.Collection {
		if err := collections.Update(t.Context(), b.db, created.ID, patch); err != nil {
			t.Fatal(err)
		}
		return must(collections.List(t.Context(), b.db))[0]
	}
	equal(t, *update(collections.Patch{}).Cover, cards.Cover{
		CardID: b.bolt, Name: "Lightning Bolt", Artist: new("Christopher Moeller"),
		Image: new("https://cards.scryfall.io/display/" + b.bolt + ".webp"), Colors: []string{"R"},
	})
	chosen := update(collections.Patch{CoverCardID: new(&b.delver), Note: new("On the shelf"), Pinned: new(true)})
	equal(t, chosen.Cover.CardID, b.delver)
	equal(t, []any{chosen.Name, chosen.Note, chosen.Pinned}, []any{"Box", "On the shelf", true})
	again := update(collections.Patch{CoverCardID: new((*string)(nil))})
	equal(t, again.Cover.CardID, b.bolt)
	equal(t, []any{again.Note, again.Pinned, again.CoverCardID}, []any{"On the shelf", true, (*string)(nil)})

	unknown := "gone"
	err := collections.Update(t.Context(), b.db, created.ID, collections.Patch{CoverCardID: new(&unknown)})
	fails(t, err, "unknownCard")
	fails(t, collections.Update(t.Context(), b.db, 99, collections.Patch{Note: new("")}), "collectionGone")
}

func (b *box) deleteCollection(id int, keepCards bool) collections.Deleted {
	b.t.Helper()
	for _, c := range must(collections.List(b.t.Context(), b.db)) {
		if c.ID == id {
			return collections.Deleted{
				ID: c.ID, Name: c.Name, Color: c.Color, Note: c.Note, Pinned: c.Pinned, CoverCardID: c.CoverCardID,
				Copies: must(collections.Delete(b.t.Context(), b.db, id, keepCards)), KeepCards: keepCards,
			}
		}
	}
	b.t.Fatal("there is no such collection")
	return collections.Deleted{}
}

func TestDeleteAndRestore(t *testing.T) {
	b := newBox(t)
	id := must(collections.Create(t.Context(), b.db, "Box", "pink")).ID
	b.create("Newer one")
	patch := collections.Patch{Note: new("On the shelf"), Pinned: new(true), CoverCardID: new(&b.delver)}
	if err := collections.Update(t.Context(), b.db, id, patch); err != nil {
		t.Fatal(err)
	}
	b.add(id, b.bolt, 3)
	b.add(id, b.ring, 1)
	b.add(collections.Unsorted, b.bolt, 2)
	b.exec("UPDATE entries SET added_at = '2020-01-01Z'::timestamptz + id * interval '1 day'")
	list := func() []collections.Collection { return must(collections.List(t.Context(), b.db)) }
	restore := func(deleted collections.Deleted) {
		t.Helper()
		if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
			t.Fatal(err)
		}
	}
	before, entries := list(), b.entries()

	emptied := b.deleteCollection(id, false)
	equal(t, b.sizes(), map[string]int{"Newer one": 0, "Unsorted": 2})
	restore(emptied)
	equal(t, list(), before)
	equal(t, b.entries(), entries)

	kept := b.deleteCollection(id, true)
	equal(t, b.entries(), []string{
		"0 lightning bolt nonfoil en near_mint 5 2020-01-04", "0 sol ring nonfoil en near_mint 1 2020-01-03",
	})
	restore(kept)
	equal(t, list(), before)
	equal(t, b.entries(), entries)

	_, err := collections.Delete(t.Context(), b.db, 99, false)
	fails(t, err, "collectionGone")
}

func TestRestoreLeavesMovedCardsAlone(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	b.add(id, b.bolt, 3)
	deleted := b.deleteCollection(id, true)
	binder := b.create("Binder")
	must(collections.MoveAll(t.Context(), b.db, collections.Unsorted, binder))
	if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
		t.Fatal(err)
	}
	equal(t, b.sizes(), map[string]int{"Binder": 3, "Box": 0, "Unsorted": 0})
	fails(t, collections.Restore(t.Context(), b.db, deleted), "collectionExists")
}

func TestRestoreWhenTheIDIsTaken(t *testing.T) {
	b := newBox(t)
	taken := b.create("Box")
	deleted := collections.Deleted{ID: taken, Name: "Binder", Color: "red"}
	if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
		t.Fatal(err)
	}
	equal(t, b.sizes(), map[string]int{"Binder": 0, "Box": 0, "Unsorted": 0})
	b.create("Another one")
}
