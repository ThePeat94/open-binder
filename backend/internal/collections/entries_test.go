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

const unsorted = collections.Unsorted

func TestAddEntry(t *testing.T) {
	b := newBox(t)
	b.add(unsorted, b.bolt, 1)
	entry := b.add(unsorted, b.bolt, 2)
	equal(t, *entry, collections.Entry{
		ID: entry.ID, CollectionName: "Unsorted", Price: new(0.89),
		Copy: collections.Copy{CardID: b.bolt, Finish: "nonfoil", Language: "en", Condition: "near_mint", Quantity: 3},
	})
	b.add(unsorted, b.bolt, 1, foil)
	b.add(b.create("Box"), b.alphaBolt, 1)

	entries := must(collections.CardEntries(t.Context(), b.db, "oracle-Lightning Bolt"))
	described := make([]string, len(entries))
	for index, entry := range entries {
		described[index] = fmt.Sprint(entry.CollectionName, " ", entry.Finish, " ", *entry.Price)
	}
	equal(t, described, []string{"Box nonfoil 412.5", "Unsorted nonfoil 0.89", "Unsorted foil 1.4"})

	_, err := collections.AddEntry(t.Context(), b.db, collections.PlainCopy("gone"))
	fails(t, err, "unknownCard")
	lost := collections.PlainCopy(b.bolt)
	lost.CollectionID = 99
	_, err = collections.AddEntry(t.Context(), b.db, lost)
	fails(t, err, "collectionGone")
}

func TestUpdateEntryMergesEqualOnes(t *testing.T) {
	b := newBox(t)
	plain, shiny := b.add(unsorted, b.bolt, 2), b.add(unsorted, b.bolt, 1, foil)
	merged := must(collections.UpdateEntry(t.Context(), b.db, shiny.ID, collections.EntryPatch{Finish: new("nonfoil")}))
	equal(t, []int{merged.ID, merged.Quantity}, []int{shiny.ID, 3})
	_, err := collections.UpdateEntry(t.Context(), b.db, plain.ID, collections.EntryPatch{Quantity: new(1)})
	fails(t, err, "entryGone")
	_, err = collections.UpdateEntry(t.Context(), b.db, shiny.ID, collections.EntryPatch{CollectionID: new(99)})
	fails(t, err, "collectionGone")

	changed := must(collections.UpdateEntry(t.Context(), b.db, shiny.ID, collections.EntryPatch{
		CollectionID: new(b.create("Box")), Language: new("de"), Condition: new("played"), Quantity: new(7),
	}))
	equal(t, []any{changed.CollectionName, changed.Language, changed.Condition, changed.Quantity},
		[]any{"Box", "de", "played", 7})
}

func TestUpdateSomeOfTheCopies(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	id := b.add(unsorted, b.bolt, 4).ID
	b.exec("UPDATE entries SET added_at = '2020-01-01Z'")
	update := func(patch collections.EntryPatch) int {
		t.Helper()
		patch.Copies = new(1)
		entry := must(collections.UpdateEntry(t.Context(), b.db, id, patch))
		equal(t, entry.ID, id)
		return entry.Quantity
	}
	equal(t, update(collections.EntryPatch{CollectionID: &box}), 3)
	equal(t, update(collections.EntryPatch{CollectionID: &box}), 2)
	equal(t, update(collections.EntryPatch{Finish: new("foil")}), 1)
	_, err := collections.UpdateEntry(t.Context(), b.db, id, collections.EntryPatch{CollectionID: new(99), Copies: new(1)})
	fails(t, err, "collectionGone")
	equal(t, b.entries(), []string{
		"0 lightning bolt foil en near_mint 1 2020-01-01",
		"0 lightning bolt nonfoil en near_mint 1 2020-01-01",
		fmt.Sprint(box, " lightning bolt nonfoil en near_mint 2 2020-01-01"),
	})
	equal(t, update(collections.EntryPatch{CollectionID: &box}), 3)
}

func TestRemoveEntry(t *testing.T) {
	b := newBox(t)
	id := b.add(unsorted, b.bolt, 2).ID
	equal(t, must(collections.UpdateEntry(t.Context(), b.db, id, collections.EntryPatch{Quantity: new(0)})), nil)
	equal(t, b.entries(), []string{})
	_, err := collections.UpdateEntry(t.Context(), b.db, id, collections.EntryPatch{Quantity: new(0)})
	fails(t, err, "entryGone")
}

func (b *box) search(search collections.EntrySearch) *collections.EntryPage {
	b.t.Helper()
	search.Limit = max(search.Limit, 60)
	return must(collections.SearchEntries(b.t.Context(), b.db, search))
}

func TestSearchEntries(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.bolt, 4)
	b.add(box, b.ring, 1)
	b.add(b.create("Binder"), b.delver, 1)

	cheap := b.search(collections.EntrySearch{Text: "mv=1", Sort: "name", Collection: &box})
	equal(t, []any{cheap.Total, cheap.Cards, cheap.Value, cheap.Sort}, []any{2, 5, 4.66, "name"})
	red := b.search(collections.EntrySearch{Text: "c:r", Sort: "name", Collection: &box})
	equal(t, red.Entries[0].Card.Name, "Lightning Bolt")
	equal(t, len(red.Entries), 1)

	var places []string
	for _, entry := range b.search(collections.EntrySearch{Sort: "name"}).Entries {
		places = append(places, entry.CollectionName+" "+entry.CollectionColor)
	}
	equal(t, places, []string{"Binder amber", "Box teal", "Box teal"})
	search := collections.EntrySearch{Sort: "name", Offset: 1, Limit: 1}
	second := must(collections.SearchEntries(t.Context(), b.db, search))
	equal(t, second.Entries[0].CardID, b.bolt)
	equal(t, second.Total, 3)
}

func TestSortEntries(t *testing.T) {
	b := newBox(t)
	b.add(unsorted, b.limDul, 1) // has no price without foil
	b.add(unsorted, b.ring, 2)
	b.add(unsorted, b.bolt, 3)
	for sort, want := range map[string][2][]string{
		"name":     {{b.bolt, b.limDul, b.ring}, {b.ring, b.limDul, b.bolt}},
		"quantity": {{b.limDul, b.ring, b.bolt}, {b.bolt, b.ring, b.limDul}},
		"price":    {{b.bolt, b.ring, b.limDul}, {b.ring, b.bolt, b.limDul}},
		"released": {{b.limDul, b.bolt, b.ring}, {b.ring, b.bolt, b.limDul}},
	} {
		for index, desc := range []bool{false, true} {
			var ids []string
			for _, entry := range b.search(collections.EntrySearch{Sort: sort, Desc: desc}).Entries {
				ids = append(ids, entry.CardID)
			}
			if !slices.Equal(ids, want[index]) {
				t.Errorf("%s, descending %t: got %v, want %v", sort, desc, ids, want[index])
			}
		}
	}
	b.exec("UPDATE entries SET added_at = '2020-01-01Z' WHERE card_id = $1", b.ring)
	equal(t, b.search(collections.EntrySearch{Sort: "added"}).Entries[0].CardID, b.ring)
}

func TestSortBySet(t *testing.T) {
	b := newBox(t)
	printing := func(set, number, day string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Set, card.CollectorNumber, card.ReleasedAt = set, number, day
		})
	}
	added := []cards.ScryfallCard{printing("old", "1", "2020-01-01")}
	for _, number := range []string{"100", "12b", "A-10", "12a"} {
		added = append(added, printing("new", number, "2024-01-01"))
	}
	b.insert(added...)
	for _, card := range added {
		b.add(unsorted, card.ID, 1)
	}
	numbers := func(desc bool) []string {
		var numbers []string
		for _, entry := range b.search(collections.EntrySearch{Sort: "set", Desc: desc}).Entries {
			numbers = append(numbers, entry.Card.SetCode+" "+entry.Card.CollectorNumber)
		}
		return numbers
	}
	equal(t, numbers(true), []string{"new A-10", "new 12a", "new 12b", "new 100", "old 1"})
	equal(t, numbers(false), []string{"old 1", "new A-10", "new 12a", "new 12b", "new 100"})
}

func TestMainSetComesFirst(t *testing.T) {
	b := newBox(t)
	id := b.create("Box")
	for _, set := range [][2]string{
		{"new", "2026-04-01"}, {"ttmt", "2026-03-06"}, {"tmc", "2026-03-06"}, {"rel", "2026-03-06"}, {"old", "2020-01-01"},
		{"tmt", "2026-03-06"}, {"pza", "2026-03-06"}, {"ptmt", "2026-05-01"}, {"arel", "2026-03-06"},
	} {
		card := cardtest.New(func(card *cards.ScryfallCard) { card.Set, card.ReleasedAt = set[0], set[1] })
		b.insert(card)
		b.add(id, card.ID, 1)
	}
	inList := func(desc bool) string {
		var codes []string
		for offset := 0; offset == len(codes); offset += 4 {
			search := collections.EntrySearch{Collection: &id, Sort: "set", Desc: desc, Offset: offset, Limit: 4}
			for _, entry := range must(collections.SearchEntries(t.Context(), b.db, search)).Entries {
				codes = append(codes, *entry.Group)
			}
		}
		return strings.Join(codes, " ")
	}
	inBinder := func(orders ...string) string {
		if err := collections.SetUpBinder(t.Context(), b.db, id, binderBy(orders...)); err != nil {
			t.Fatal(err)
		}
		var codes []string
		for _, entry := range must(collections.ReadBinder(t.Context(), b.db, id)).Entries {
			codes = append(codes, entry.Card.SetCode)
		}
		return strings.Join(codes, " ")
	}
	expect := func(ascending, descending string) {
		t.Helper()
		equal(t, []string{inList(false), inList(true)}, []string{ascending, descending})
		equal(t, []string{inBinder("set", "number"), inBinder("-set", "number")}, []string{ascending, descending})
		equal(t, []string{inBinder("set"), inBinder("color", "-set", "name")}, []string{ascending, descending})
	}

	expect("old arel pza rel tmc tmt ttmt new ptmt", "ptmt new arel pza rel tmc tmt ttmt old")
	b.exec(`INSERT INTO sets (code, name, released_at, release_code) VALUES
		('old', 'Old', '2020-01-01', 'old'), ('rel', 'Release', '2026-03-06', 'rel'), ('arel', 'Art', '2026-03-06', 'rel'),
		('tmt', 'TMNT', '2026-03-06', 'tmt'), ('pza', 'Source Material', '2026-03-06', 'tmt'),
		('tmc', 'Eternal', '2026-03-06', 'tmt'), ('ttmt', 'Tokens', '2026-03-06', 'tmt'),
		('ptmt', 'Promos', '2026-05-01', 'tmt')`)
	expect("old rel arel tmt ptmt pza tmc ttmt new", "new rel arel tmt ptmt pza tmc ttmt old")
}

func TestGroups(t *testing.T) {
	b := newBox(t)
	added := []cards.ScryfallCard{
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.TypeLine, card.CMC = "Forest", "Basic Land — Forest", new(0.0)
		}),
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.TypeLine, card.Colors = "Bear", "Creature — Bear", []string{"G"}
			card.CMC, card.Rarity = new(2.0), "rare"
		}),
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.TypeLine, card.Colors = "Arbor", "Land Creature — Forest Dryad", []string{"G"}
			card.CMC = new(0.0)
		}),
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.TypeLine, card.Colors = "Little", "Creature — Human", []string{"W"}
			card.CMC = new(0.5)
		}),
	}
	b.insert(added...)
	for _, card := range added {
		b.add(unsorted, card.ID, 2)
	}
	for _, id := range []string{b.bolt, b.elf, b.delver, b.ring, b.limDul} {
		b.add(unsorted, id, 1)
	}
	list := func(sort string, desc bool) []string {
		var list []string
		for _, entry := range b.search(collections.EntrySearch{Sort: sort, Desc: desc}).Entries {
			front, _, _ := strings.Cut(entry.Card.Name, " //")
			list = append(list, *entry.Group+": "+front)
		}
		return list
	}
	equal(t, list("color", false), []string{
		"W: Little", "U: Delver of Secrets", "B: Lim-Dûl the Necromancer", "R: Lightning Bolt", "G: Arbor", "G: Bear",
		"multi: Bloodbraid Elf", "colorless: Sol Ring", "land: Forest",
	})
	equal(t, list("type", false), []string{
		"creature: Bear", "creature: Bloodbraid Elf", "creature: Delver of Secrets",
		"creature: Lim-Dûl the Necromancer", "creature: Little", "instant: Lightning Bolt", "artifact: Sol Ring",
		"land: Arbor", "land: Forest",
	})
	equal(t, list("rarity", true)[:3],
		[]string{"mythic: Lim-Dûl the Necromancer", "rare: Bear", "uncommon: Bloodbraid Elf"})
	equal(t, list("cmc", false)[:4], []string{"0.0: Arbor", "0.0: Forest", "0.5: Little", "1.0: Delver of Secrets"})

	page := must(collections.SearchEntries(t.Context(), b.db, collections.EntrySearch{Sort: "type", Limit: 2}))
	equal(t, page.Groups, map[string]int{"creature": 7, "instant": 1, "artifact": 1, "land": 4})
	equal(t, len(page.Entries), 2)
	named := b.search(collections.EntrySearch{Sort: "name"})
	equal(t, named.Groups, map[string]int{})
	equal(t, named.Entries[0].Group, nil)
}

func TestGroupsByType(t *testing.T) {
	b := newBox(t)
	types := map[string]string{
		"Legendary Enchantment Creature — God":  "creature",
		"Artifact Land":                         "land",
		"Sorcery // Land":                       "sorcery",
		"Token Creature — Goblin":               "creature",
		"Tribal Instant — Goblin":               "instant",
		"Kindred Enchantment — Elf":             "enchantment",
		"Battle — Siege // Creature — Dinosaur": "battle",
		"Legendary Planeswalker — Jace":         "planeswalker",
		"Conspiracy":                            "other",
		"Card":                                  "other",
	}
	for typeLine := range types {
		card := cardtest.New(func(card *cards.ScryfallCard) { card.TypeLine = typeLine })
		b.insert(card)
		b.add(unsorted, card.ID, 1)
	}
	entries := b.search(collections.EntrySearch{Sort: "type"}).Entries
	equal(t, len(entries), len(types))
	for _, entry := range entries {
		if want := types[entry.Card.TypeLine]; *entry.Group != want {
			t.Errorf("%s: got %s, want %s", entry.Card.TypeLine, *entry.Group, want)
		}
	}
}
