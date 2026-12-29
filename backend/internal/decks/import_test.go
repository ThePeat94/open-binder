package decks_test

import (
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/decks"
)

func newImportApp(t *testing.T) app {
	t.Helper()
	a := newApp(t)
	cardtest.Insert(t, a.db, cardtest.Named("Hazmat Suit (Used)"), cardtest.New(func(card *cards.ScryfallCard) {
		card.Name, card.Layout, card.Set, card.CollectorNumber = "Fire // Ice", "split", "apc", "128"
	}))
	a.exec("UPDATE cards SET collector_number = '141' WHERE set_code = 'clu'")
	return a
}

func (a app) importText(id int, text string, isReplacing bool) decks.ImportResult {
	a.Helper()
	result, err := decks.Import(a.Context(), a.db, id, text, isReplacing)
	a.must(err)
	return result
}

// firstInSearch is the first card when somebody searches for cards to add to the deck.
func (a app) firstInSearch(query string, deck int) cards.Summary {
	a.Helper()
	page, err := cards.SearchCards(a.Context(), a.db, cards.Search{Query: query, Sort: "price", Deck: deck, Limit: 1})
	a.must(err)
	if len(page.Cards) == 0 {
		a.Fatalf("no card for %q", query)
	}
	return page.Cards[0]
}

func lines(lines ...string) string { return strings.Join(lines, "\n") }

func TestImportFindsCards(t *testing.T) {
	a := newImportApp(t)
	created := a.create("Burn", "", lines(
		"4x Lightning Bolt (CLU) 141 *F*", "2 Lightning Bolt (LEA)", "1 Delver of Secrets", "1 Fire/Ice",
		"1 Lim-Dul the Necromancer", "1 Hazmat Suit (Used)", "SB: 1 Sol Ring",
	))
	assertEqual(t, created.Added, 11)
	assertEqual(t, created.Problems, []decks.ImportProblem{})
	assertEqual(t, a.contents(created.ID), []string{
		"main 1 Delver of Secrets // Insectile Aberration (isd)", "main 1 Fire // Ice (apc)",
		"main 1 Hazmat Suit (Used) (tst)", "main 2 Lightning Bolt (lea)", "main 4 Lightning Bolt (clu)",
		"main 1 Lim-Dûl the Necromancer (tsp)", "side 1 Sol Ring (blc)",
	})
}

func TestImportFindsThePrintedName(t *testing.T) {
	a := newImportApp(t)
	named := func(name, number string, flavor *string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Set, card.CollectorNumber, card.FlavorName = name, "fca", number, flavor
		})
	}
	cheap := named("Farseek", "46", nil)
	cheap.Prices = cardtest.Prices("eur", "0.10")
	cardtest.Insert(t, a.db,
		named("Farseek", "45", new("Newfound Adventure")), cheap, named("Copy", "47", new("Sol Ring")))

	created := a.create("Printed", "", "1 Newfound Adventure (FCA) 45\n1 Sol Ring")
	assertEqual(t, created.Problems, []decks.ImportProblem{})
	list := a.get(created.ID).List
	assertEqual(t, []any{list[0].Card.Name, list[0].Card.FlavorName}, []any{"Farseek", new("Newfound Adventure")})
	assertEqual(t, []any{list[1].Card.Name, list[1].Card.FlavorName}, []any{"Sol Ring", (*string)(nil)})
	assertEqual(t, a.contents(a.create("Again", "", "1 Newfound Adventure").ID), []string{"main 1 Farseek (fca)"})
}

func TestImportReportsWhatItCouldNotFollow(t *testing.T) {
	a := newImportApp(t)
	created := a.create("Burn", "", lines(
		"4 Lightnig Bolt", "1 Sol Ring (C21) 263", "", "1 Lightning Strike (CLU) 141", "1 Qqqqqqqqqqqq", "0 Sol Ring",
	))
	assertEqual(t, created.Problems, []decks.ImportProblem{
		{Line: 1, Text: "4 Lightnig Bolt", Message: apperr.NewMessage("unknownCard", nil), Suggestion: &decks.Suggestion{
			Change: decks.Change{CardID: a.bolt, Section: decks.Main, Quantity: 4}, Name: "Lightning Bolt",
		}},
		{Line: 2, Text: "1 Sol Ring (C21) 263", Added: true,
			Message: apperr.NewMessage("otherPrinting", apperr.Params{"printing": "C21 263"})},
		{Line: 4, Text: "1 Lightning Strike (CLU) 141", Added: true,
			Message: apperr.NewMessage("otherName", apperr.Params{"card": "Lightning Bolt"})},
		{Line: 5, Text: "1 Qqqqqqqqqqqq", Message: apperr.NewMessage("unknownCard", nil)},
		{Line: 6, Text: "0 Sol Ring", Message: apperr.NewMessage("quantityIsZero", nil)},
	})
	assertEqual(t, created.Added, 2)
	assertEqual(t, a.contents(created.ID), []string{"main 1 Lightning Bolt (clu)", "main 1 Sol Ring (blc)"})
}

func TestImportSuggestsTheClosestName(t *testing.T) {
	a := newApp(t)
	cardtest.Insert(t, a.db,
		cardtest.Named("Atraxa's Fall"), cardtest.Named("Atraxa, Praetors' Voice"), cardtest.Named("Arcana"))
	for wanted, want := range map[string]string{
		"Lightnig Bolt": "Lightning Bolt", "Atraxa": "Atraxa, Praetors' Voice", "Sol Rnig": "Sol Ring",
		"Completely Different": "",
	} {
		result := a.importText(a.deck(wanted), wanted, false)
		got := ""
		if suggestion := result.Problems[0].Suggestion; suggestion != nil {
			got = suggestion.Name
		}
		if got != want {
			t.Errorf("%s: got %q, want %q", wanted, got, want)
		}
	}
}

func TestImportSuggestsNamesOnlyForTheFirstUnknownLines(t *testing.T) {
	a := newApp(t)
	result := a.importText(a.deck("Typos"), strings.Repeat("1 Lightnig Bolt\n", 60), false)
	suggested := 0
	for index, problem := range result.Problems {
		assertEqual(t, problem.Line, index+1)
		assertEqual(t, problem.Message, apperr.NewMessage("unknownCard", nil))
		if problem.Suggestion != nil {
			suggested++
		}
	}
	assertEqual(t, []int{len(result.Problems), suggested}, []int{60, 50})
}

func TestImportPrefersAPrintingForTheFormatThenACheapOne(t *testing.T) {
	a := newApp(t)
	assertPrinting := func(format, want string) {
		t.Helper()
		id := a.create("Burn", format, "Lightning Bolt").ID
		assertEqual(t, a.contents(id), []string{"main 1 Lightning Bolt (" + want + ")"})
	}
	a.exec(`UPDATE cards SET legalities = '{"oldschool": "legal"}' WHERE set_code = 'lea'`)
	assertPrinting("oldschool", "lea")
	a.exec("UPDATE cards SET legalities = '{}'")
	assertPrinting("", "clu")
	a.exec("UPDATE cards SET eur = NULL, eur_foil = NULL WHERE set_code = 'clu'")
	assertPrinting("", "lea")
}

func TestImportTakesARegularCheapLand(t *testing.T) {
	a := newApp(t)
	land := func(name, set, day string, prices ...string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Set, card.ReleasedAt, card.Prices = name, set, day, cardtest.Prices(prices...)
		})
	}
	expensive := land("Forest", "sld", "2026-05-01", "eur", "43.20")
	fullArt := land("Forest", "unh", "2025-01-01", "eur", "0.03")
	fullArt.FullArt = true
	onlyFoil := land("Swamp", "trk", "2026-11-01", "eur_foil", "0.05")
	onlyFoil.FullArt, onlyFoil.Finishes = true, []string{"foil"}
	bothFinishes := land("Swamp", "fdn", "2024-11-15", "eur", "0.80", "eur_foil", "2.00")
	bothFinishes.FullArt = true
	cardtest.Insert(t, a.db, expensive, land("Forest", "sld", "2026-05-02", "eur", "0.05"),
		land("Forest", "fdn", "2024-11-15", "eur", "0.12"), land("Forest", "usg", "1998-10-12", "eur", "0.04"),
		fullArt, land("Forest", "sum", "1994-06-21", "eur", "0.02"), onlyFoil, bothFinishes)
	a.own(expensive.ID, 20)

	id := a.create("Lands", "", "10 Forest\n20 Swamp").ID
	assertEqual(t, a.contents(id), []string{"main 10 Forest (fdn)", "main 20 Swamp (fdn)"})
	empty := a.deck("Empty")
	for _, name := range []string{"forest", "swamp"} {
		assertEqual(t, a.firstInSearch(name, empty).SetCode, "fdn")
	}
}

func TestImportStaysWithThePrintingOfTheDeck(t *testing.T) {
	a := newApp(t)
	id := a.create("Burn", "", "3 Lightning Bolt (LEA)").ID
	a.importText(id, "1 Lightning Bolt", false)
	assertEqual(t, a.contents(id), []string{"main 4 Lightning Bolt (lea)"})
	assertEqual(t, a.firstInSearch("bolt", id).SetCode, "lea")
	assertEqual(t, a.firstInSearch("bolt s:clu", id).SetCode, "clu")
	a.importText(id, "2 Lightning Bolt", true)
	assertEqual(t, a.contents(id), []string{"main 2 Lightning Bolt (lea)"})
}

func TestSearchShowsThePriceOfThePrintingThatItAdds(t *testing.T) {
	a := newApp(t)
	for text, want := range map[string]string{"": "clu", "1 Lightning Bolt (LEA)": "lea"} {
		id := a.create("Burn", "", text).ID
		shown := a.firstInSearch("bolt", id)
		a.add(id, shown.ID, 1, "side")
		for _, card := range a.get(id).List {
			assertEqual(t, card.Card.SetCode, want)
			assertEqual(t, card.Card.Price, shown.Price)
		}
	}
}

func TestCreateNeedsAKnownCardInTheList(t *testing.T) {
	a := newApp(t)
	empty := a.create("Empty", "", "")
	assertEqual(t, empty.ImportResult, decks.ImportResult{Problems: []decks.ImportProblem{}, Changes: []decks.Change{}})
	_, err := decks.Create(t.Context(), a.db, decks.Patch{Name: new("Burn")}, "Hello world, how are you?")
	assertFails(t, err, 400, "noKnownCardInText", nil)
	_, err = decks.Create(t.Context(), a.db, decks.Patch{Name: new("Burn"), CoverCardID: new("gone")}, "")
	assertFails(t, err, 404, "unknownCard", nil)
	assertEqual(t, len(a.list()), 1)
}

func TestImportAddsOrReplacesAndCanBeUndone(t *testing.T) {
	a := newApp(t)
	id := a.create("Burn", "", "4 Lightning Bolt").ID
	a.importText(id, "1 Lightning Bolt\nSideboard\n1 Sol Ring", false)
	before := []string{"main 5 Lightning Bolt (clu)", "side 1 Sol Ring (blc)"}
	assertEqual(t, a.contents(id), before)

	_, err := decks.Import(t.Context(), a.db, id, "none of these", true)
	assertFails(t, err, 400, "noKnownCardInText", nil)
	assertEqual(t, a.contents(id), before)

	result := a.importText(id, "2 Sol Ring", true)
	assertEqual(t, result.Changes, []decks.Change{
		{CardID: a.bolt, Section: decks.Main, Quantity: -5}, {CardID: a.solRing, Section: decks.Side, Quantity: -1},
		{CardID: a.solRing, Section: decks.Main, Quantity: 2},
	})
	assertEqual(t, a.contents(id), []string{"main 2 Sol Ring (blc)"})
	a.change(id, undo(result.Changes)...)
	assertEqual(t, a.contents(id), before)

	_, err = decks.Import(t.Context(), a.db, 99, "2 Sol Ring", true)
	assertFails(t, err, 404, "deckGone", nil)
}

func TestImportReadsAnExportedList(t *testing.T) {
	a := newImportApp(t)
	created := a.create("Copy", "", lines(
		"Commander", "1 Lim-Dûl the Necromancer (TSP) 3", "",
		"Deck", "1 Fire // Ice (APC) 128", "3 Lightning Bolt (LEA) 1", "2 Lightning Bolt (CLU) 141", "",
		"Sideboard", "1 Delver of Secrets // Insectile Aberration (ISD) 6", "", "Maybeboard", "1 Goblin",
	))
	assertEqual(t, created.Added, 9)
	assertEqual(t, a.contents(created.ID), []string{
		"commander 1 Lim-Dûl the Necromancer (tsp)", "main 1 Fire // Ice (apc)", "main 3 Lightning Bolt (lea)",
		"main 2 Lightning Bolt (clu)", "side 1 Delver of Secrets // Insectile Aberration (isd)", "maybe 1 Goblin (tdom)",
	})
}
