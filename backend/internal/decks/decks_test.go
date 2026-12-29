package decks_test

import (
	"errors"
	"fmt"
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/decks"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5/pgxpool"
)

var longAgo = time.Date(2020, time.January, 1, 0, 0, 0, 0, time.UTC)

// app is a database with the sample cards.
type app struct {
	*testing.T
	db                                            *pgxpool.Pool
	alphaBolt, bolt, limDul, elf, solRing, delver string
}

func newApp(t *testing.T) app {
	t.Helper()
	db, sample := storetest.New(t), cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	return app{
		T: t, db: db,
		alphaBolt: sample[cardtest.AlphaBolt].ID, bolt: sample[cardtest.Bolt].ID, limDul: sample[cardtest.LimDul].ID,
		elf: sample[cardtest.Elf].ID, solRing: sample[cardtest.Ring].ID, delver: sample[cardtest.Delver].ID,
	}
}

func (a app) must(err error) {
	a.Helper()
	if err != nil {
		a.Fatal(err)
	}
}

func (a app) exec(sql string, args ...any) {
	a.Helper()
	_, err := a.db.Exec(a.Context(), sql, args...)
	a.must(err)
}

func (a app) create(name, format, text string) decks.Created {
	a.Helper()
	created, err := decks.Create(a.Context(), a.db, decks.Patch{Name: &name, Format: &format}, text)
	a.must(err)
	return created
}

func (a app) deck(name string) int {
	a.Helper()
	return a.create(name, "modern", "").ID
}

func (a app) builtDeck(name string) int {
	a.Helper()
	id := a.deck(name)
	a.update(id, decks.Patch{Built: new(true)})
	return id
}

func (a app) update(id int, patch decks.Patch) decks.Deck {
	a.Helper()
	deck, err := decks.Update(a.Context(), a.db, id, patch)
	a.must(err)
	return deck
}

func (a app) change(id int, changes ...decks.Change) decks.Detail {
	a.Helper()
	deck, err := decks.ChangeCards(a.Context(), a.db, id, changes)
	a.must(err)
	return deck
}

func (a app) add(id int, cardID string, quantity int, section decks.Section) {
	a.Helper()
	a.change(id, decks.Change{CardID: cardID, Section: section, Quantity: quantity})
}

func (a app) get(id int) decks.Detail {
	a.Helper()
	deck, err := decks.Get(a.Context(), a.db, id)
	a.must(err)
	return deck
}

func (a app) list() []decks.Summary {
	a.Helper()
	list, err := decks.List(a.Context(), a.db)
	a.must(err)
	return list
}

func (a app) own(cardID string, quantity int) {
	a.Helper()
	a.exec(`INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (0, $1, 'nonfoil', 'en', 'nm', $2)`, cardID, quantity)
}

func (a app) contents(id int) []string {
	a.Helper()
	contents := []string{}
	for _, card := range a.get(id).List {
		text := fmt.Sprintf("%s %d %s (%s)", card.Section, card.Quantity, card.Card.Name, card.Card.SetCode)
		contents = append(contents, text)
	}
	return contents
}

func assertEqual(t testing.TB, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}
}

func assertFails(t testing.TB, err error, status int, id string, params apperr.Params) {
	t.Helper()
	want := apperr.New(status, id, params)
	known := new(apperr.Error)
	if !errors.As(err, &known) || !reflect.DeepEqual(known, want) {
		t.Errorf("got the error %v, want %v", err, want)
	}
}

func undo(changes []decks.Change) []decks.Change {
	undone := make([]decks.Change, len(changes))
	for index, change := range changes {
		undone[index] = change
		undone[index].Quantity = -change.Quantity
	}
	return undone
}

func TestListShowsTheLastChangedDeckFirst(t *testing.T) {
	a := newApp(t)
	burn := a.deck("Burn")
	a.deck("Leer")
	a.exec("UPDATE decks SET updated_at = $1", longAgo)
	a.add(burn, a.bolt, 4, decks.Main)
	a.add(burn, a.elf, 2, decks.Commander)
	a.add(burn, a.delver, 4, decks.Side)

	list := a.list()
	if len(list) != 2 {
		t.Fatalf("got %d decks", len(list))
	}
	first, second := list[0], list[1]
	assertEqual(t, []any{first.Name, first.Format, first.Cards, first.Colors, first.Commanders},
		[]any{"Burn", decks.Optional("modern"), 6, []string{"R", "G"}, []string{"Bloodbraid Elf"}})
	assertEqual(t, []any{second.Name, second.Cards, second.Colors, second.Commanders, second.Cover},
		[]any{"Leer", 0, []string{}, []string{}, (*cards.Cover)(nil)})
	assertEqual(t, second.UpdatedAt.Equal(longAgo), true)
}

func TestUpdateChangesOnlyWhatIsSet(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.update(id, decks.Patch{Name: new("Red")})
	deck := a.update(id, decks.Patch{Format: new("")})
	assertEqual(t, []any{deck.Name, deck.Format, deck.Built}, []any{"Red", decks.Optional(""), false})
	deck = a.update(id, decks.Patch{Built: new(true)})
	assertEqual(t, []any{deck.Name, deck.Format, deck.Built}, []any{"Red", decks.Optional(""), true})

	_, err := decks.Update(t.Context(), a.db, id, decks.Patch{CoverCardID: new("gone")})
	assertFails(t, err, 404, "unknownCard", nil)
	_, err = decks.Update(t.Context(), a.db, 99, decks.Patch{CoverCardID: new("gone")})
	assertFails(t, err, 404, "deckGone", nil)
}

func TestOnlyPinnedOrArchivedDecksKeepTheirPlace(t *testing.T) {
	a := newApp(t)
	older, newer := a.deck("Older"), a.deck("Newer")
	a.exec("UPDATE decks SET updated_at = '2020-01-01'::timestamptz + id * interval '1 day'")
	a.update(older, decks.Patch{Pinned: new(true), Archived: new(true)})
	assertEqual(t, a.list()[0].ID, newer)
	a.update(older, decks.Patch{Note: new("Needs more lands"), Labels: &[]string{"Tournament"}})
	first := a.list()[0]
	assertEqual(t, []any{first.ID, first.Pinned, first.Archived, first.Note, first.Labels},
		[]any{older, true, true, "Needs more lands", []string{"Tournament"}})
	assertEqual(t, a.update(older, decks.Patch{Labels: &[]string{}}).Labels, []string{})
}

func TestCover(t *testing.T) {
	a := newApp(t)
	land := cardtest.New(func(card *cards.ScryfallCard) {
		card.Name, card.TypeLine, card.Prices = "Dual Land", "Land", cardtest.Prices("eur", "300.00")
	})
	cardtest.Insert(t, a.db, land)
	id := a.deck("Burn")
	assertCover := func(want string) {
		t.Helper()
		if cover := a.get(id).Cover; cover == nil || cover.Name != want {
			t.Errorf("got the cover %+v, want %s", cover, want)
		}
	}
	if cover := a.get(id).Cover; cover != nil {
		t.Errorf("an empty deck has the cover %+v", cover)
	}
	a.add(id, land.ID, 1, decks.Main)
	assertCover("Dual Land")
	a.add(id, a.bolt, 1, decks.Main)
	assertCover("Lightning Bolt")
	a.add(id, a.elf, 1, decks.Commander)
	assertCover("Bloodbraid Elf")
	a.update(id, decks.Patch{CoverCardID: &a.bolt})
	assertCover("Lightning Bolt")

	copied, err := decks.Copy(t.Context(), a.db, id, "Copy")
	a.must(err)
	assertEqual(t, copied.CoverCardID, decks.Optional(a.bolt))
	a.update(id, decks.Patch{CoverCardID: new("")})
	assertCover("Bloodbraid Elf")
}

func TestCopyChangesOnItsOwn(t *testing.T) {
	a := newApp(t)
	id := a.builtDeck("Burn")
	a.add(id, a.bolt, 4, decks.Main)
	copied, err := decks.Copy(t.Context(), a.db, id, "Burn 2")
	a.must(err)
	assertEqual(t, []any{copied.Name, copied.Format, copied.Built}, []any{"Burn 2", decks.Optional("modern"), false})
	a.add(copied.ID, a.bolt, -4, decks.Main)
	assertEqual(t, a.contents(id), []string{"main 4 Lightning Bolt (clu)"})
	assertEqual(t, a.contents(copied.ID), []string{})

	_, err = decks.Copy(t.Context(), a.db, 99, "Nothing")
	assertFails(t, err, 404, "deckGone", nil)
}

func TestDelete(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.add(id, a.bolt, 1, decks.Main)
	a.must(decks.Delete(t.Context(), a.db, id))
	var left int
	a.must(a.db.QueryRow(t.Context(), "SELECT count(*) FROM deck_cards").Scan(&left))
	assertEqual(t, left, 0)
	_, err := decks.Get(t.Context(), a.db, id)
	assertFails(t, err, 404, "deckGone", nil)
	assertFails(t, decks.Delete(t.Context(), a.db, id), 404, "deckGone", nil)
}

func TestChangesMoveCardsAndChooseAnotherPrinting(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.add(id, a.bolt, 3, decks.Main)
	a.add(id, a.bolt, 1, decks.Main)
	a.change(id,
		decks.Change{CardID: a.bolt, Section: decks.Main, Quantity: -2},
		decks.Change{CardID: a.bolt, Section: decks.Side, Quantity: 1},
		decks.Change{CardID: a.alphaBolt, Section: decks.Main, Quantity: 1},
	)
	assertEqual(t, a.contents(id), []string{
		"main 1 Lightning Bolt (lea)", "main 2 Lightning Bolt (clu)", "side 1 Lightning Bolt (clu)",
	})
}

func TestChangesAreAppliedTogetherOrNotAtAll(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	_, err := decks.ChangeCards(t.Context(), a.db, id, []decks.Change{
		{CardID: a.solRing, Section: decks.Main, Quantity: 1}, {CardID: a.bolt, Section: decks.Main, Quantity: -1},
	})
	assertFails(t, err, 409, "notEnoughInDeck", apperr.Params{"card": "Lightning Bolt"})
	_, err = decks.ChangeCards(t.Context(), a.db, id, []decks.Change{
		{CardID: a.solRing, Section: decks.Main, Quantity: 1}, {CardID: "gone", Section: decks.Main, Quantity: 1},
	})
	assertFails(t, err, 404, "unknownCard", nil)
	assertEqual(t, a.contents(id), []string{})
}

func TestAddCopiesFillsUpToWhatTheFormatAllows(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.add(id, a.alphaBolt, 1, decks.Side)
	a.add(id, a.bolt, 4, decks.Maybe)
	result, err := decks.AddCopies(t.Context(), a.db, id, []decks.Copies{{a.bolt, 2}, {a.alphaBolt, 3}, {a.delver, 2}})
	a.must(err)
	assertEqual(t, result, decks.AddedCopies{Added: 5, LeftOut: 2, Changes: []decks.Change{
		{CardID: a.bolt, Section: decks.Main, Quantity: 2}, {CardID: a.alphaBolt, Section: decks.Main, Quantity: 1},
		{CardID: a.delver, Section: decks.Main, Quantity: 2},
	}})
	assertEqual(t, a.contents(id), []string{
		"main 2 Delver of Secrets // Insectile Aberration (isd)", "main 1 Lightning Bolt (lea)",
		"main 2 Lightning Bolt (clu)", "side 1 Lightning Bolt (lea)", "maybe 4 Lightning Bolt (clu)",
	})
	a.change(id, undo(result.Changes)...)
	assertEqual(t, a.contents(id), []string{"side 1 Lightning Bolt (lea)", "maybe 4 Lightning Bolt (clu)"})
}

func TestAddCopiesKeepsToTheLimitOfTheFormat(t *testing.T) {
	for _, test := range []struct {
		name, format, text string
		copies             func(a app) []decks.Copies
		added, leftOut     int
	}{
		{"one copy next to a commander, but many basic lands", "commander", "Commander\nLim-Dûl the Necromancer",
			func(a app) []decks.Copies { return []decks.Copies{{a.limDul, 1}, {a.solRing, 3}, {a.delver, 30}} }, 31, 3},
		{"one copy of a restricted card", "vintage", "",
			func(a app) []decks.Copies { return []decks.Copies{{a.solRing, 3}} }, 1, 2},
		{"everything without a format", "", "",
			func(a app) []decks.Copies { return []decks.Copies{{a.bolt, 9}} }, 9, 0},
		{"nothing when the deck is full", "modern", "4 Lightning Bolt",
			func(a app) []decks.Copies { return []decks.Copies{{a.bolt, 2}} }, 0, 2},
		{"nothing when nothing is wanted", "modern", "", func(app) []decks.Copies { return nil }, 0, 0},
	} {
		t.Run(test.name, func(t *testing.T) {
			a := newApp(t)
			a.exec("UPDATE cards SET type_line = 'Basic Land — Island' WHERE id = $1", a.delver)
			id := a.create("Burn", test.format, test.text).ID
			a.exec("UPDATE decks SET updated_at = $1", longAgo)
			result, err := decks.AddCopies(t.Context(), a.db, id, test.copies(a))
			a.must(err)
			assertEqual(t, []int{result.Added, result.LeftOut}, []int{test.added, test.leftOut})
			assertEqual(t, a.get(id).UpdatedAt.Equal(longAgo), test.added == 0)
			if result.Changes == nil {
				t.Error("the interface needs an empty list of changes")
			}
		})
	}

	a := newApp(t)
	_, err := decks.AddCopies(t.Context(), a.db, a.deck("Burn"), []decks.Copies{{"gone", 1}})
	assertFails(t, err, 404, "unknownCard", nil)
}

func TestNeedsCompareWithCopiesOfAnyPrinting(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.add(id, a.bolt, 3, decks.Main)
	a.add(id, a.alphaBolt, 1, decks.Side)
	a.add(id, a.delver, 4, decks.Maybe)
	a.add(id, a.elf, 2, decks.Main)
	a.own(a.alphaBolt, 1)
	a.own(a.bolt, 1)

	deck := a.get(id)
	assertEqual(t, deck.Needs, []decks.Need{
		{OracleID: "oracle-Bloodbraid Elf", Name: "Bloodbraid Elf", Needed: 2, Missing: 2, Price: new(0.35),
			OtherDecks: []decks.OtherDeck{}},
		{OracleID: "oracle-Lightning Bolt", Name: "Lightning Bolt", Needed: 4, Owned: 2, Missing: 2, Price: new(0.89),
			OtherDecks: []decks.OtherDeck{}},
	})
	assertEqual(t, []int{deck.Missing.Cards, deck.Missing.WithoutPrice, deck.Borrowed}, []int{4, 0, 0})
	if want := 2*0.89 + 2*0.35; math.Abs(deck.Missing.Price-want) > 0.001 {
		t.Errorf("the missing cards cost %v, want %v", deck.Missing.Price, want)
	}
	assertEqual(t, []any{deck.List[0].Card.Name, deck.List[0].Card.Owned}, []any{"Bloodbraid Elf", 0})
	assertEqual(t, []any{deck.List[1].Card.SetCode, deck.List[1].Card.Owned}, []any{"clu", 2})
}

func TestNeedsNameOtherBuiltDecksWithTheSameCopies(t *testing.T) {
	a := newApp(t)
	burn, zoo, perhaps := a.deck("Burn"), a.builtDeck("Zoo"), a.builtDeck("Vielleicht")
	a.own(a.bolt, 5)
	a.add(burn, a.bolt, 4, decks.Main)
	a.add(zoo, a.alphaBolt, 3, decks.Main)
	a.add(perhaps, a.bolt, 4, decks.Maybe)

	need := a.get(burn).Needs[0]
	assertEqual(t, []int{need.Missing, need.Borrowed}, []int{0, 2})
	assertEqual(t, need.OtherDecks, []decks.OtherDeck{{ID: zoo, Name: "Zoo", Quantity: 3}})
	need = a.get(zoo).Needs[0]
	assertEqual(t, []int{need.Missing, need.Borrowed}, []int{0, 0})
	assertEqual(t, need.OtherDecks, []decks.OtherDeck{})
	borrowed := map[string]int{}
	for _, deck := range a.list() {
		borrowed[deck.Name] = deck.Borrowed
	}
	assertEqual(t, borrowed, map[string]int{"Burn": 2, "Zoo": 0, "Vielleicht": 0})
}

func TestCardDecks(t *testing.T) {
	a := newApp(t)
	burn, zoo := a.builtDeck("Burn"), a.deck("Zoo")
	a.add(burn, a.bolt, 3, decks.Main)
	a.add(burn, a.alphaBolt, 1, decks.Main)
	a.add(burn, a.bolt, 2, decks.Side)
	a.add(zoo, a.bolt, 4, decks.Maybe)
	found, err := decks.CardDecks(t.Context(), a.db, "oracle-Lightning Bolt")
	a.must(err)
	assertEqual(t, found, []decks.CardDeck{
		{ID: burn, Name: "Burn", Built: true, Section: decks.Main, Quantity: 4},
		{ID: burn, Name: "Burn", Built: true, Section: decks.Side, Quantity: 2},
		{ID: zoo, Name: "Zoo", Section: decks.Maybe, Quantity: 4},
	})
	found, err = decks.CardDecks(t.Context(), a.db, "oracle-Goblin")
	a.must(err)
	assertEqual(t, found, []decks.CardDeck{})
}

func TestPrices(t *testing.T) {
	for _, test := range []struct {
		name, change, setCode string
		quantity              int
		stats                 float64
		missing               decks.Missing
	}{
		{"a printing that is not allowed in tournaments does not count",
			"is_extra = true WHERE set_code = 'clu'", "lea", 1, 412.5, decks.Missing{Cards: 1, Price: 412.5}},
		{"no printing has a price",
			"eur = NULL, eur_foil = NULL", "lea", 1, 0, decks.Missing{Cards: 1, WithoutPrice: 1}},
		{"the placeholders of Summer Magic do not count",
			"set_code = 'sum', eur = 0.02 WHERE set_code = 'clu'", "lea", 1, 412.5, decks.Missing{Cards: 1, Price: 412.5}},
		{"a printing without a price costs as much as the cheapest one",
			"eur = NULL, eur_foil = NULL WHERE set_code = 'clu'", "clu", 2, 825, decks.Missing{Cards: 2, Price: 825}},
	} {
		t.Run(test.name, func(t *testing.T) {
			a := newApp(t)
			id := a.deck("Burn")
			cardID := a.alphaBolt
			if test.setCode == "clu" {
				cardID = a.bolt
			}
			a.add(id, cardID, test.quantity, decks.Main)
			a.exec("UPDATE cards SET " + test.change)
			deck := a.get(id)
			assertEqual(t, deck.Missing, test.missing)
			assertEqual(t, []float64{deck.Stats.Price, deck.Price}, []float64{test.stats, test.stats})
		})
	}
}

func TestBasicLandsAreNeverMissing(t *testing.T) {
	a := newApp(t)
	a.exec("UPDATE cards SET type_line = 'Basic Land — Mountain' WHERE id = $1", a.solRing)
	id := a.deck("Burn")
	a.add(id, a.solRing, 20, decks.Main)
	deck := a.get(id)
	assertEqual(t, []int{deck.Missing.Cards, deck.Needs[0].Needed, deck.Needs[0].Missing}, []int{0, 20, 0})
}

func problemIDs(problems []decks.Problem) []string {
	ids := []string{}
	for _, problem := range problems {
		ids = append(ids, problem.Message.ID)
	}
	return ids
}

func TestProblemsInTheFormatOfTheDeck(t *testing.T) {
	a := newApp(t)
	id := a.deck("Burn")
	a.add(id, a.bolt, 60, decks.Main)
	a.add(id, a.solRing, 1, decks.Main)
	assertEqual(t, a.get(id).Problems, []decks.Problem{
		{Kind: "copies", OracleID: "oracle-Lightning Bolt", Message: apperr.NewMessage("tooManyCopies",
			apperr.Params{"card": "Lightning Bolt", "copies": 60, "limit": 4, "isRestricted": false})},
		{Kind: "legality", OracleID: "oracle-Sol Ring", Message: apperr.NewMessage("notLegal",
			apperr.Params{"card": "Sol Ring", "format": "modern"})},
	})
	assertEqual(t, len(a.list()[0].Problems), 2)
	a.update(id, decks.Patch{Format: new("")})
	assertEqual(t, a.get(id).Problems, []decks.Problem{})
}

func TestOldPrintingsAreAllowedInOldSchool(t *testing.T) {
	a := newApp(t)
	a.exec(`UPDATE cards SET legalities = '{"oldschool": "legal"}' WHERE set_code = 'lea'`)
	id := a.create("Old", "oldschool", "").ID
	a.add(id, a.bolt, 1, decks.Main)
	assertEqual(t, problemIDs(a.get(id).Problems), []string{"deckTooSmall", "legalInOtherPrinting"})
	a.change(id, decks.Change{CardID: a.bolt, Section: decks.Main, Quantity: -1},
		decks.Change{CardID: a.alphaBolt, Section: decks.Main, Quantity: 1})
	assertEqual(t, problemIDs(a.get(id).Problems), []string{"deckTooSmall"})
}

func TestPauperCommanderHasToBePrintedAsUncommon(t *testing.T) {
	a := newApp(t)
	id := a.create("Elf", "paupercommander", "").ID
	a.add(id, a.elf, 1, decks.Commander)
	assertEqual(t, problemIDs(a.get(id).Problems), []string{"deckTooSmall"})
	a.exec("UPDATE cards SET rarity = 'rare' WHERE id = $1", a.elf)
	assertEqual(t, problemIDs(a.get(id).Problems), []string{"cannotLead", "deckTooSmall"})
}
