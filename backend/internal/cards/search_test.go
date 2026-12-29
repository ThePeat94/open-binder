package cards_test

import (
	"fmt"
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

// search fills in what the interface sends when nobody has changed anything.
func search(t *testing.T, db store.DB, wanted cards.Search) cards.Page {
	t.Helper()
	if wanted.Sort == "" {
		wanted.Sort = "name"
	}
	if wanted.Limit == 0 {
		wanted.Limit = 60
	}
	page, err := cards.SearchCards(t.Context(), db, wanted)
	if err != nil {
		t.Fatalf("%+v: %v", wanted, err)
	}
	return page
}

func change(t *testing.T, db store.DB, sql string, args ...any) {
	t.Helper()
	if _, err := db.Exec(t.Context(), sql, args...); err != nil {
		t.Fatal(err)
	}
}

func textsOf(page cards.Page, text func(card cards.Summary) string) []string {
	texts := []string{}
	for _, card := range page.Cards {
		texts = append(texts, text(card))
	}
	return texts
}

func namesOf(page cards.Page) []string {
	return textsOf(page, func(card cards.Summary) string { return card.Name })
}

func setsOf(page cards.Page) []string {
	return textsOf(page, func(card cards.Summary) string { return card.SetCode })
}

func expect(t *testing.T, what string, got, want []string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Errorf("%s: got %q, want %q", what, got, want)
	}
}

func setupSearch(t *testing.T, more ...cards.ScryfallCard) store.DB {
	db := storetest.New(t)
	cardtest.Insert(t, db, append(cardtest.Sample(), more...)...)
	return db
}

func TestSearchShowsOnePrintingOfEachCard(t *testing.T) {
	db := setupSearch(t)
	expect(t, "all", namesOf(search(t, db, cards.Search{})), []string{elf, delver, bolt, limDul, ring})

	page := search(t, db, cards.Search{Query: "bolt"})
	if page.Total != 1 || page.Cards[0].SetCode != "clu" || *page.Cards[0].Price != 0.89 || page.Cards[0].Printings != 2 {
		t.Errorf("got %+v", page)
	}
	prints := search(t, db, cards.Search{Query: "bolt", IsForPrints: true})
	expect(t, "every printing", setsOf(prints), []string{"clu", "lea"})
	expect(t, "the searched set", setsOf(search(t, db, cards.Search{Query: "bolt s:lea"})), []string{"lea"})
}

func TestSearchSortsByThePriceInThePicture(t *testing.T) {
	db := setupSearch(t)
	change(t, db, "UPDATE cards SET eur = 700 WHERE set_code = 'clu'")
	if price := search(t, db, cards.Search{Query: "bolt"}).Cards[0].Price; *price != 700 {
		t.Errorf("got the price %v", *price)
	}
	dearest := namesOf(search(t, db, cards.Search{Sort: "price", IsDescending: true}))
	expect(t, "dearest first", dearest, []string{bolt, limDul, ring, delver, elf})
	cheapest := namesOf(search(t, db, cards.Search{Sort: "price"}))
	expect(t, "cheapest first", cheapest, []string{elf, delver, ring, limDul, bolt})

	change(t, db, "UPDATE cards SET eur = NULL, eur_foil = NULL WHERE name = 'Sol Ring'")
	for _, isDescending := range []bool{false, true} {
		names := namesOf(search(t, db, cards.Search{Sort: "price", IsDescending: isDescending}))
		if names[len(names)-1] != ring {
			t.Errorf("the card without a price is not the last one: %q", names)
		}
	}
}

func TestSearchSorts(t *testing.T) {
	db := setupSearch(t)
	for _, test := range []struct {
		search cards.Search
		want   []string
	}{
		{cards.Search{Sort: "name", IsDescending: true}, []string{ring, limDul, bolt, delver, elf}},
		{cards.Search{Sort: "cmc"}, []string{delver, bolt, ring, elf, limDul}},
		{cards.Search{Sort: "cmc", IsDescending: true}, []string{limDul, elf, delver, bolt, ring}},
		{cards.Search{Sort: "released"}, []string{limDul, elf, delver, bolt, ring}},
		{cards.Search{Sort: "released", IsDescending: true}, []string{ring, bolt, delver, elf, limDul}},
	} {
		expect(t, fmt.Sprintf("%+v", test.search), namesOf(search(t, db, test.search)), test.want)
	}
}

func TestSearchFindsThePrintedName(t *testing.T) {
	regular := cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.ReleasedAt = "Farseek", "2026-01-01" })
	adventure := cardtest.New(func(card *cards.ScryfallCard) {
		card.Name, card.FlavorName, card.ReleasedAt = "Farseek", new("Newfound Adventure"), "2025-06-13"
	})
	db := setupSearch(t, regular, adventure)

	for _, test := range []struct {
		search    cards.Search
		id        string
		printings int
	}{
		{cards.Search{Query: "newfound"}, adventure.ID, 1},
		{cards.Search{Query: "farseek"}, regular.ID, 2},
		{cards.Search{Query: "farseek -newfound", IsForPrints: true}, regular.ID, 1},
	} {
		page := search(t, db, test.search)
		if len(page.Cards) != 1 || page.Cards[0].ID != test.id || page.Cards[0].Printings != test.printings {
			t.Errorf("%q: got %+v", test.search.Query, page)
		}
	}
	card, err := cards.GetCard(t.Context(), db, adventure.ID)
	if err != nil {
		t.Fatal(err)
	}
	if card.Printings[0].FlavorName != nil || *card.Printings[1].FlavorName != "Newfound Adventure" {
		t.Errorf("got the printings %+v", card.Printings)
	}
}

func TestSearchAvoidsSummerMagic(t *testing.T) {
	db := setupSearch(t)
	change(t, db, "UPDATE cards SET set_code = 'sum', eur = 0.02 WHERE set_code = 'clu'")
	expect(t, "any printing", setsOf(search(t, db, cards.Search{Query: "bolt"})), []string{"lea"})
	expect(t, "only that printing", setsOf(search(t, db, cards.Search{Query: "bolt s:sum"})), []string{"sum"})
}

func TestSearchForADeck(t *testing.T) {
	db := setupSearch(t)
	change(t, db, "UPDATE cards SET eur = 0.60 WHERE set_code = 'lea'")
	change(t, db, "INSERT INTO decks (id, name) VALUES (1, 'Empty'), (2, 'Burn')")
	change(t, db, "INSERT INTO deck_cards SELECT 2, 'main', id, 1 FROM cards WHERE set_code = 'clu'")
	for deck, want := range []string{"clu", "lea", "clu"} {
		got := setsOf(search(t, db, cards.Search{Query: "bolt", Deck: deck}))
		expect(t, fmt.Sprintf("deck %d", deck), got, []string{want})
	}
	expect(t, "the searched set", setsOf(search(t, db, cards.Search{Query: "bolt s:lea", Deck: 2})), []string{"lea"})
}

func TestSearchCountsOwnedCopies(t *testing.T) {
	db := setupSearch(t)
	change(t, db, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		SELECT 0, id, finish, 'en', 'good', 2 FROM cards, unnest(finishes) AS finish WHERE set_code = 'lea'`)
	if owned := search(t, db, cards.Search{Query: "bolt"}).Cards[0].Owned; owned != 4 {
		t.Errorf("got %d of the card", owned)
	}
	prints := search(t, db, cards.Search{Query: "bolt", IsForPrints: true}).Cards
	if prints[0].Owned != 0 || prints[1].Owned != 4 {
		t.Errorf("got %d and %d of the printings", prints[0].Owned, prints[1].Owned)
	}
}

func TestSearchPages(t *testing.T) {
	db := setupSearch(t)
	first := search(t, db, cards.Search{Limit: 2})
	second := search(t, db, cards.Search{Limit: 2, Offset: 2})
	if first.Total != 5 || second.Total != 5 {
		t.Errorf("got the totals %d and %d", first.Total, second.Total)
	}
	expect(t, "two pages", append(namesOf(first), namesOf(second)...), []string{elf, delver, bolt, limDul})
	if last := search(t, db, cards.Search{Offset: 5}); last.Total != 0 || last.Cards == nil || len(last.Cards) != 0 {
		t.Errorf("behind the last page: got %+v", last)
	}
}

type release struct {
	set, day string
	numbers  []string
	name     string
}

func insertReleases(t *testing.T, db store.DB, releases ...release) {
	t.Helper()
	var added []cards.ScryfallCard
	for _, release := range releases {
		for _, number := range release.numbers {
			added = append(added, cardtest.New(func(card *cards.ScryfallCard) {
				card.Set, card.ReleasedAt, card.CollectorNumber = release.set, release.day, number
				if release.name != "" {
					card.Name = release.name
				}
			}))
		}
	}
	cardtest.Insert(t, db, added...)
}

func expectNumbers(t *testing.T, db store.DB, wanted cards.Search, want ...string) {
	t.Helper()
	wanted.Sort = "number"
	numbers := textsOf(search(t, db, wanted), func(card cards.Summary) string {
		return card.SetCode + " " + card.CollectorNumber
	})
	expect(t, fmt.Sprintf("%+v", wanted), numbers, want)
}

func TestSearchByNumber(t *testing.T) {
	for _, ordered := range [][]string{
		{"7", "A-10", "12", "12a", "12b", "DMR-12", "100", "M11-120", "2X2-134", "141", "141★", "TD0-A144"},
		{"2020-3", "2020-10", "2021-1"},
		{"bk9", "bk140", "bk140sb"},
	} {
		db := storetest.New(t)
		var want []string
		for _, number := range ordered {
			want = append(want, "tst "+number)
		}
		slices.Reverse(ordered)
		insertReleases(t, db, release{set: "tst", day: "2024-01-01", numbers: ordered})
		expectNumbers(t, db, cards.Search{}, want...)
		slices.Reverse(want)
		expectNumbers(t, db, cards.Search{IsDescending: true}, want...)
	}
}

func TestSearchByNumberKeepsSetsApart(t *testing.T) {
	db := storetest.New(t)
	insertReleases(t, db,
		release{set: "old", day: "2020-01-01", numbers: []string{"1", "2"}},
		release{set: "zzz", day: "2024-01-01", numbers: []string{"1", "2"}},
		release{set: "aaa", day: "2024-01-01", numbers: []string{"1", "2"}},
	)
	expectNumbers(t, db, cards.Search{}, "aaa 1", "aaa 2", "zzz 1", "zzz 2", "old 1", "old 2")
	expectNumbers(t, db, cards.Search{IsDescending: true}, "aaa 2", "aaa 1", "zzz 2", "zzz 1", "old 2", "old 1")
}

func TestSearchByNumberKeepsASetTogether(t *testing.T) {
	db := storetest.New(t)
	insertReleases(t, db,
		release{set: "sld", day: "2019-12-03", numbers: []string{"1", "3"}},
		release{set: "sld", day: "2026-01-01", numbers: []string{"2"}},
		release{set: "mid", day: "2021-09-24", numbers: []string{"1"}},
	)
	expectNumbers(t, db, cards.Search{}, "mid 1", "sld 1", "sld 2", "sld 3")
}

func TestSearchShowsARegularPrinting(t *testing.T) {
	const channeler, elves = "Essence Channeler", "Llanowar Elves"
	oldAndNew := []release{
		{set: "old", day: "2020-01-01", numbers: []string{"1"}, name: elves},
		{set: "new", day: "2024-01-01", numbers: []string{"50"}, name: elves},
	}
	for _, test := range []struct {
		name     string
		releases []release
		change   string
		want     string
	}{
		{"and not a special one from the same set", []release{
			{set: "old", day: "2020-01-01", numbers: []string{"1"}, name: channeler},
			{set: "new", day: "2024-01-01", numbers: []string{"356", "12", "1012"}, name: channeler},
			{set: "new", day: "2026-01-01", numbers: []string{"700"}, name: channeler},
		}, "", "new 12"},
		{
			"and not one that is only there in foil", oldAndNew,
			"UPDATE cards SET finishes = '{foil}' WHERE set_code = 'new'", "old 1",
		},
		{"with a price", oldAndNew, "UPDATE cards SET eur = 0.2 WHERE set_code = 'old'", "old 1"},
	} {
		t.Run(test.name, func(t *testing.T) {
			db := storetest.New(t)
			insertReleases(t, db, test.releases...)
			change(t, db, test.change)
			expectNumbers(t, db, cards.Search{}, test.want)
		})
	}
}

func TestSearchByNumberUsesTheShownPrinting(t *testing.T) {
	db := storetest.New(t)
	insertReleases(t, db,
		release{set: "old", day: "2020-01-01", numbers: []string{"1"}, name: "Llanowar Elves"},
		release{set: "new", day: "2024-01-01", numbers: []string{"50"}, name: "Llanowar Elves"},
		release{set: "old", day: "2020-01-01", numbers: []string{"3"}},
		release{set: "new", day: "2024-01-01", numbers: []string{"7"}},
	)
	expectNumbers(t, db, cards.Search{}, "new 7", "new 50", "old 3")
	expectNumbers(t, db, cards.Search{Query: "s:old"}, "old 1", "old 3")
	expectNumbers(t, db, cards.Search{IsForPrints: true}, "new 7", "new 50", "old 1", "old 3")
}

func TestGetCard(t *testing.T) {
	sample := cardtest.Sample()
	db := storetest.New(t)
	cardtest.Insert(t, db, sample...)

	card, err := cards.GetCard(t.Context(), db, sample[cardtest.Delver].ID)
	if err != nil {
		t.Fatal(err)
	}
	if card.ManaCost != "{U}" || card.Colors[0] != "U" || *card.Power != "1" || *card.EURFoil != 18 {
		t.Errorf("got %+v", card)
	}
	expect(t, "both faces", card.Images, []string{
		"https://cards.scryfall.io/display/front.webp", "https://cards.scryfall.io/display/back.webp",
	})

	change(t, db, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (0, $1, 'foil', 'en', 'good', 2), (0, $1, 'nonfoil', 'en', 'good', 1)`, sample[cardtest.AlphaBolt].ID)
	card, err = cards.GetCard(t.Context(), db, sample[cardtest.AlphaBolt].ID)
	if err != nil {
		t.Fatal(err)
	}
	var printings []string
	for _, printing := range card.Printings {
		printings = append(printings, fmt.Sprint(printing.SetCode, " ", printing.Owned))
	}
	expect(t, "all printings", printings, []string{"clu 0", "lea 3"})
	if card.SetCode != "lea" || card.Owned != 3 {
		t.Errorf("got %d copies from %s", card.Owned, card.SetCode)
	}

	if card, err := cards.GetCard(t.Context(), db, "nope"); card != nil || err != nil {
		t.Errorf("an unknown card gives %v, %v", card, err)
	}
}
