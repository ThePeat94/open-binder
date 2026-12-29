package cards_test

import (
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

func TestFinder(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	godzilla := cardtest.New(func(card *cards.ScryfallCard) {
		card.Name, card.FlavorName = "Zilortha, Strength Incarnate", new("Godzilla, King of the Monsters")
		card.Set, card.SetName, card.CollectorNumber = "iko", "Ikoria", "275"
	})
	cardtest.Insert(t, db, append(sample, godzilla)...)
	alpha, clue, delver := sample[cardtest.AlphaBolt], sample[cardtest.Bolt], sample[cardtest.Delver]

	for _, test := range []struct {
		name    string
		wanted  cards.Wanted
		id      string
		differs cards.Difference
	}{
		{"by ID", cards.Wanted{ScryfallID: alpha.ID, Name: "Something else"}, alpha.ID, cards.SameCard},
		{"by name, regular and cheap", cards.Wanted{Name: "lightning bolt"}, clue.ID, cards.SameCard},
		{"by name and set", cards.Wanted{Name: "Lightning Bolt", Set: "LEA"}, alpha.ID, cards.SameCard},
		{"by the name of the set", cards.Wanted{Name: "Lightning Bolt", SetName: "Limited Edition Alpha"}, alpha.ID,
			cards.SameCard},
		{"by set and number", cards.Wanted{Set: "clu", Number: clue.CollectorNumber}, clue.ID, cards.SameCard},
		{"from another set", cards.Wanted{Name: "Lightning Bolt", Set: "m11"}, clue.ID, cards.OtherSet},
		{"with another number", cards.Wanted{Name: "Lightning Bolt", Set: "lea", Number: "999"}, alpha.ID, cards.OtherNumber},
		{"with an unknown name", cards.Wanted{Name: "Blitzschlag", Set: "clu", Number: clue.CollectorNumber}, clue.ID,
			cards.OtherName},
		{"by the front of a double-faced card", cards.Wanted{Name: "Delver of Secrets"}, delver.ID, cards.SameCard},
		{"by the name printed on it", cards.Wanted{Name: "Godzilla, King of the Monsters"}, godzilla.ID, cards.SameCard},
	} {
		t.Run(test.name, func(t *testing.T) {
			found, err := cards.NewFinder(db, nil).Find(t.Context(), test.wanted)
			if err != nil || found == nil {
				t.Fatalf("got %v, %v", found, err)
			}
			if found.ID != test.id || found.Differs != test.differs {
				t.Errorf("got %s that differs in %q, want %s and %q", found.ID, found.Differs, test.id, test.differs)
			}
		})
	}

	list := []cards.Wanted{
		{Name: "Lightning Bolt", Set: "lea"}, {Name: "Blitzschlag"}, {Name: "Lightning Bolt"}, {ScryfallID: delver.ID},
		{Name: "Lightning Bolt", Set: "lea", Number: "999"}, {Name: "Lightning Bolt", Set: "lea"},
	}
	var ids []string
	finder := cards.NewFinder(db, nil)
	all, err := finder.FindAll(t.Context(), list)
	for _, found := range all {
		if found == nil {
			found = &cards.Found{ID: "unknown"}
		}
		ids = append(ids, found.ID+string(found.Differs))
	}
	want := []string{alpha.ID, "unknown", clue.ID, delver.ID, alpha.ID + "number", alpha.ID}
	if err != nil || !slices.Equal(ids, want) {
		t.Errorf("got %v, %v, want %v", ids, err, want)
	}

	if found, err := finder.Find(t.Context(), cards.Wanted{Name: "Blitzschlag"}); found != nil || err != nil {
		t.Errorf("an unknown card gives %v, %v", found, err)
	}
	if found, err := finder.Suggest(t.Context(), "Lightening Bolt"); err != nil || found == nil || found.ID != clue.ID {
		t.Errorf("a typing mistake gives %v, %v", found, err)
	}
	if found, err := finder.Suggest(t.Context(), "Completely Different"); found != nil || err != nil {
		t.Errorf("another name gives %v, %v", found, err)
	}
}

func TestFinderPrefersPrintingsInUse(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	alpha, clue := sample[cardtest.AlphaBolt].ID, sample[cardtest.Bolt].ID
	find := func(deck *cards.ForDeck) string {
		t.Helper()
		found, err := cards.NewFinder(db, deck).Find(t.Context(), cards.Wanted{Name: "Lightning Bolt"})
		if err != nil {
			t.Fatal(err)
		}
		return found.ID
	}
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.Exec(t.Context(), query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity) "+
		"VALUES (0, $1, '', '', '', 1)", alpha)
	exec("INSERT INTO decks (id, name) VALUES (1, 'Burn'), (2, 'Empty')")
	if got := find(nil); got != alpha {
		t.Errorf("collection: got %s, want the owned %s", got, alpha)
	}
	if got := find(&cards.ForDeck{ID: 1}); got != clue {
		t.Errorf("empty deck: got %s, want the cheap %s", got, clue)
	}
	exec("INSERT INTO deck_cards (deck_id, section, card_id, quantity) "+
		"VALUES (1, 'main', $1, 2), (1, 'side', $2, 1)", alpha, clue)
	if got := find(&cards.ForDeck{ID: 1}); got != alpha {
		t.Errorf("deck: got %s, want %s with more copies", got, alpha)
	}
	if got := find(&cards.ForDeck{ID: 2}); got != clue {
		t.Errorf("other deck: got %s, want the cheap %s", got, clue)
	}
	exec(`UPDATE cards SET legalities = '{"oldschool": "legal"}' WHERE id = $1`, clue)
	exec(`UPDATE cards SET legalities = '{"oldschool": "not_legal"}' WHERE id = $1`, alpha)
	if got := find(&cards.ForDeck{ID: 1, Format: "oldschool"}); got != clue {
		t.Errorf("format: got %s, want the legal %s", got, clue)
	}
}

func TestNumberOf(t *testing.T) {
	for collectorNumber, want := range map[string]int{
		"120": 120, "M11-120": 120, "2020-3": 2020, "12a": 12, "A25-141": 141, "p7": 7, "★": 0, "120★": 120, "mh2-5": 2,
		"2020-A3-5": 3,
	} {
		if got := cards.NumberOf(collectorNumber); got != want {
			t.Errorf("%s: got %d, want %d", collectorNumber, got, want)
		}
	}
}

func TestNormalizeName(t *testing.T) {
	for name, want := range map[string]string{
		"Lim-Dûl the Necromancer": "lim dul the necromancer", "Æther Vial": "aether vial", "Urza's Tower": "urzas tower",
		"Jötun Grunt": "jotun grunt", "Fire // Ice": "fire ice",
	} {
		if got := cards.NormalizeName(name); got != want {
			t.Errorf("%s: got %q, want %q", name, got, want)
		}
	}
}
