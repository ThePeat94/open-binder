package collections_test

import (
	"fmt"
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/collections"
)

func copyOf(collection int, cardID string, quantity int) collections.Copy {
	copy := collections.PlainCopy(cardID)
	copy.CollectionID, copy.Quantity = collection, quantity
	return copy
}

func (b *box) remove(copies ...collections.Copy) []collections.DatedCopy {
	b.t.Helper()
	return must(collections.RemoveCopies(b.t.Context(), b.db, copies))
}

func (b *box) move(moves ...collections.Move) []collections.Move {
	b.t.Helper()
	return must(collections.MoveCopies(b.t.Context(), b.db, moves))
}

func (b *box) moveBack(moved []collections.Move) {
	b.t.Helper()
	back := make([]collections.Move, len(moved))
	for index, move := range moved {
		move.CollectionID, move.To = move.To, move.CollectionID
		back[index] = move
	}
	b.move(back...)
}

func TestRemoveOnlyTheSameKind(t *testing.T) {
	b := newBox(t)
	b.add(unsorted, b.bolt, 2)
	b.add(unsorted, b.bolt, 1, foil)
	one := copyOf(unsorted, b.bolt, 1)
	german, elsewhere := one, one
	german.Language, elsewhere.CollectionID = "de", b.create("Box")
	equal(t, len(b.remove(one, german, elsewhere)), 1)
	quantities := func() []int {
		var quantities []int
		for _, copy := range b.copies(nil, "") {
			quantities = append(quantities, copy.Quantity)
		}
		return quantities
	}
	equal(t, quantities(), []int{1, 1})
	equal(t, len(b.remove(one, one)), 1)
	equal(t, b.copies(nil, "")[0].Finish, "foil")
	equal(t, quantities(), []int{1})
}

func TestAddCopies(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	pile := []collections.Copy{copyOf(box, b.bolt, 2), copyOf(box, b.ring, 1)}
	add := func(copies ...collections.Copy) error { return collections.AddCopies(t.Context(), b.db, copies) }
	if err := add(append(pile, pile...)...); err != nil {
		t.Fatal(err)
	}
	equal(t, b.copies(&box, ""), []collections.Copy{copyOf(box, b.bolt, 4), copyOf(box, b.ring, 2)})
	fails(t, add(append(pile, copyOf(box, "gone", 1))...), "unknownCard")
	fails(t, add(append(pile, copyOf(99, b.bolt, 1))...), "collectionGone")
	bothWrong := []collections.Copy{copyOf(99, b.bolt, 1), copyOf(box, "gone", 1)}
	fails(t, add(bothWrong...), "collectionGone")
	slices.Reverse(bothWrong)
	fails(t, add(bothWrong...), "unknownCard")
	b.remove(pile...)
	equal(t, b.copies(&box, ""), pile)
}

func TestListCopiesStaysInTheCollection(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	token := cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.Layout = "Clue", "token" })
	b.insert(token)
	for _, id := range []string{b.bolt, b.ring, b.elf, token.ID} {
		b.add(box, id, 1)
		b.add(unsorted, id, 1)
	}
	for search, want := range map[string][]collections.Copy{
		"t:instant or clue":    {copyOf(box, b.bolt, 1), copyOf(box, token.ID, 1)},
		"-(t:instant or clue)": {copyOf(box, b.ring, 1), copyOf(box, b.elf, 1)},
		"t:instant or c:pink":  {copyOf(box, b.bolt, 1)},
		"t:instant) or clue":   {},
	} {
		equal(t, b.copies(&box, search), want)
	}
}

func TestMoveAndBack(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 3)
	b.add(unsorted, b.bolt, 2)
	b.add(unsorted, b.ring, 4, foil)
	b.exec("UPDATE entries SET added_at = '2020-01-01Z' WHERE finish = 'foil'")
	b.exec("UPDATE entries SET added_at = '2024-01-01Z' WHERE finish = 'nonfoil'")
	before := b.entries()

	shiny := copyOf(unsorted, b.ring, 9)
	shiny.Finish = "foil"
	moved := b.move(
		collections.Move{Copy: copyOf(unsorted, b.bolt, 1), To: box},
		collections.Move{Copy: shiny, To: box},
		collections.Move{Copy: copyOf(unsorted, b.ring, 1), To: box},
	)
	equal(t, len(moved), 2)
	equal(t, []int{moved[0].Quantity, moved[1].Quantity}, []int{1, 4})
	equal(t, moved[1].AddedAt.UTC().Format("2006-01-02"), "2020-01-01")
	equal(t, b.entries(), []string{
		"0 lightning bolt nonfoil en near_mint 1 2024-01-01",
		fmt.Sprint(box, " lightning bolt nonfoil en near_mint 4 2024-01-01"),
		fmt.Sprint(box, " sol ring foil en near_mint 4 2020-01-01"),
	})
	b.moveBack(moved)
	equal(t, b.entries(), before)
}

func TestMoveAll(t *testing.T) {
	b := newBox(t)
	b.add(unsorted, b.bolt, 2)
	b.add(unsorted, b.ring, 1)
	moveAll := func(from, to int) int {
		return len(must(collections.MoveAll(t.Context(), b.db, from, to)))
	}
	_, err := collections.MoveAll(t.Context(), b.db, unsorted, 99)
	fails(t, err, "collectionGone")
	equal(t, b.sizes(), map[string]int{"Unsorted": 3})
	box := b.create("Box")
	equal(t, moveAll(unsorted, box), 2)
	equal(t, b.sizes(), map[string]int{"Unsorted": 0, "Box": 3})
	equal(t, moveAll(box, box), 2)
	equal(t, b.sizes(), map[string]int{"Unsorted": 0, "Box": 3})
}

func TestMovedCopiesGetTheirDateBack(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 1)
	b.add(unsorted, b.bolt, 2)
	b.exec("UPDATE entries SET added_at = '2020-01-01Z'::timestamptz + collection_id * interval '1 day'")
	before := b.entries()
	moved := b.move(collections.Move{Copy: copyOf(unsorted, b.bolt, 2), To: box})
	equal(t, b.entries(), []string{fmt.Sprint(box, " lightning bolt nonfoil en near_mint 3 2020-01-02")})
	b.moveBack(moved)
	equal(t, b.entries(), before)
}

func TestMoveWithinTheTarget(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 1)
	b.add(unsorted, b.bolt, 2)
	b.exec("UPDATE entries SET added_at = '2020-01-01Z'::timestamptz + collection_id * interval '1 day'")
	moved := b.move(
		collections.Move{Copy: copyOf(unsorted, b.bolt, 2), To: box}, collections.Move{Copy: copyOf(box, b.bolt, 1), To: box},
	)
	equal(t, len(moved), 2)
	equal(t, b.entries(), []string{fmt.Sprint(box, " lightning bolt nonfoil en near_mint 3 2020-01-02")})
}

func TestRemoveAndRestore(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 3, func(copy *collections.Copy) {
		copy.Finish, copy.Language, copy.Condition = "foil", "de", "played"
	})
	b.add(unsorted, b.bolt, 1)
	b.add(box, b.ring, 2)
	b.exec("UPDATE entries SET added_at = '2020-01-01Z'::timestamptz + id * interval '1 day'")
	before := b.entries()

	red := b.copies(&box, "c:r")
	equal(t, []any{len(red), red[0].Quantity, red[0].Finish}, []any{1, 3, "foil"})
	removed := b.remove(b.copies(nil, "bolt")...)
	equal(t, len(b.entries()), 1)
	if err := collections.RestoreCopies(t.Context(), b.db, removed); err != nil {
		t.Fatal(err)
	}
	equal(t, b.entries(), before)

	b.deleteCollection(box, false)
	fails(t, collections.RestoreCopies(t.Context(), b.db, removed), "collectionGone")
}

func TestRemoveWhatAnotherDeviceHasChanged(t *testing.T) {
	b := newBox(t)
	id := b.add(unsorted, b.bolt, 2).ID
	chosen := b.copies(nil, "")
	b.add(unsorted, b.bolt, 3)
	equal(t, b.remove(chosen...)[0].Quantity, 2)
	equal(t, b.copies(nil, "")[0].Quantity, 3)

	must(collections.UpdateEntry(t.Context(), b.db, id, collections.EntryPatch{Quantity: new(0)}))
	b.add(unsorted, b.ring, 1)
	equal(t, b.remove(chosen...), []collections.DatedCopy{})
	equal(t, len(b.entries()), 1)
}

func TestThousandsOfCards(t *testing.T) {
	b := newBox(t)
	added := make([]cards.ScryfallCard, 6000)
	copies := make([]collections.Copy, len(added))
	for index := range added {
		added[index] = cardtest.New(nil)
		copies[index] = copyOf(unsorted, added[index].ID, 1)
	}
	b.insert(added...)
	if err := collections.AddCopies(t.Context(), b.db, copies); err != nil {
		t.Fatal(err)
	}
	equal(t, b.copies(nil, ""), copies)
	box := b.create("Box")
	moved := must(collections.MoveAll(t.Context(), b.db, unsorted, box))
	equal(t, b.sizes(), map[string]int{"Box": 6000, "Unsorted": 0})
	b.moveBack(moved)
	removed := b.remove(copies...)
	equal(t, len(removed), 6000)
	equal(t, len(b.entries()), 0)
	if err := collections.RestoreCopies(t.Context(), b.db, removed); err != nil {
		t.Fatal(err)
	}
	equal(t, b.copies(nil, ""), copies)
}
