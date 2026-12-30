package collections_test

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/collections"
)

func binderBy(orders ...string) collections.BinderSettings {
	settings := collections.BinderSettings{Columns: 4, Rows: 3, EachCopy: true, Gaps: true}
	for _, order := range orders {
		by, isDesc := strings.CutPrefix(order, "-")
		settings.Order = append(settings.Order, collections.BinderOrder{By: by, Desc: isDesc})
	}
	return settings
}

func TestBinderRemembersItsSettings(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	usual := must(collections.ReadBinder(t.Context(), b.db, id))
	equal(t, usual, &collections.Binder{BinderSettings: collections.BinderSettings{
		Columns: 3, Rows: 3, Order: []collections.BinderOrder{{By: "set"}, {By: "number"}}, NewPages: true, Gaps: true,
	}, Entries: []collections.ListedEntry{}, Sets: map[string]collections.BinderSet{}})

	for _, settings := range []collections.BinderSettings{binderBy("set", "number"), binderBy("-price")} {
		if err := collections.SetUpBinder(t.Context(), b.db, id, settings); err != nil {
			t.Fatal(err)
		}
		equal(t, must(collections.ReadBinder(t.Context(), b.db, id)).BinderSettings, settings)
	}

	deleted := b.deleteCollection(id, false)
	_, err := collections.ReadBinder(t.Context(), b.db, id)
	fails(t, err, "collectionGone")
	fails(t, collections.SetUpBinder(t.Context(), b.db, id, usual.BinderSettings), "collectionGone")
	if err := collections.Restore(t.Context(), b.db, deleted); err != nil {
		t.Fatal(err)
	}
	equal(t, must(collections.ReadBinder(t.Context(), b.db, id)).BinderSettings, binderBy("-price"))

	_, err = collections.ReadBinder(t.Context(), b.db, unsorted)
	fails(t, err, "unsortedIsFixed")
}

func TestBinderSortsWithinItsGroups(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	card := func(name, color, set, number string, manaValue float64) {
		added := cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Colors, card.CMC = name, []string{color}, &manaValue
			card.Set, card.CollectorNumber, card.ReleasedAt = set, number, "2024-01-01"
		})
		b.insert(added)
		b.add(id, added.ID, 2)
	}
	card("Ash", "R", "two", "3", 5)
	card("Bat", "R", "one", "20", 1)
	card("Cat", "R", "two", "1", 5)
	card("Dew", "U", "one", "4", 2)
	b.add(unsorted, b.bolt, 1)

	for order, want := range map[string]string{
		"color,cmc,name":  "U Dew, R Bat, R Ash, R Cat",
		"color,-cmc,name": "U Dew, R Ash, R Cat, R Bat",
		"-color,-name":    "R Cat, R Bat, R Ash, U Dew",
		"set,number":      "one Dew, one Bat, two Cat, two Ash",
		"set,-name":       "one Dew, one Bat, two Cat, two Ash",
		"-name":           "- Dew, - Cat, - Bat, - Ash",
		"added":           "- Ash, - Bat, - Cat, - Dew",
	} {
		if err := collections.SetUpBinder(t.Context(), b.db, id, binderBy(strings.Split(order, ",")...)); err != nil {
			t.Fatal(err)
		}
		var got []string
		for _, entry := range must(collections.ReadBinder(t.Context(), b.db, id)).Entries {
			group := "-"
			if entry.Group != nil {
				group = *entry.Group
			}
			got = append(got, fmt.Sprint(group, " ", entry.Card.Name))
		}
		if strings.Join(got, ", ") != want {
			t.Errorf("%s: got %s, want %s", order, strings.Join(got, ", "), want)
		}
	}
}

func TestBinderKnowsThePlacesInTheSets(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	card := func(set, number string) string {
		added := cardtest.New(func(card *cards.ScryfallCard) {
			card.Set, card.CollectorNumber, card.ReleasedAt = set, number, "2024-01-01"
		})
		b.insert(added)
		return added.ID
	}
	ten, _, special, two := card("one", "10"), card("one", "1"), card("one", "2★"), card("one", "2")
	other := card("two", "7")
	card("three", "1")
	for _, owned := range []string{ten, special, two, other} {
		b.add(id, owned, 1)
	}
	b.add(id, two, 1, func(copy *collections.Copy) { copy.Finish = "foil" })
	equal(t, must(collections.ReadBinder(t.Context(), b.db, id)).Sets, map[string]collections.BinderSet{
		"one": {Cards: 4, Places: map[string]int{two: 2, special: 3, ten: 4}},
		"two": {Cards: 1, Places: map[string]int{other: 1}},
	})
}

func TestCollectionKnowsTheSheetsOfItsBinder(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	sheets := func() int {
		found := must(collections.List(t.Context(), b.db))
		return found[slices.IndexFunc(found, func(c collections.Collection) bool { return c.ID == id })].BinderSheets
	}
	equal(t, sheets(), 0)
	settings := binderBy("set")
	settings.Sheets = 20
	if err := collections.SetUpBinder(t.Context(), b.db, id, settings); err != nil {
		t.Fatal(err)
	}
	equal(t, sheets(), 20)
}
