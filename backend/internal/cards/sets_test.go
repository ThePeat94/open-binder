package cards_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
)

func listSets(t *testing.T, db store.DB) []cards.Set {
	t.Helper()
	sets, err := cards.ListSets(t.Context(), db)
	if err != nil {
		t.Fatal(err)
	}
	return sets
}

func TestListSets(t *testing.T) {
	db := storetest.New(t)
	if sets := listSets(t, db); sets == nil || len(sets) != 0 {
		t.Errorf("without cards: got %v", sets)
	}
	cardtest.Insert(t, db, cardtest.Sample()...)
	got, err := json.Marshal(listSets(t, db)[0])
	if err != nil {
		t.Fatal(err)
	}
	const want = `{"code":"blc","name":"Bloomburrow Commander","releasedAt":"2024-08-02",` +
		`"release":{"code":"blc","name":"Bloomburrow Commander","releasedAt":"2024-08-02"},` +
		`"cards":1,"owned":0,"cover":null}`
	if string(got) != want {
		t.Errorf("got %s, want %s", got, want)
	}
}

func TestListSetsKeepsReleasesTogether(t *testing.T) {
	db := storetest.New(t)
	var added []cards.ScryfallCard
	for _, set := range []struct {
		code, day string
		cards     int
	}{
		{"tfra", "2026-10-02", 2}, {"frc", "2026-10-02", 3}, {"fra", "2026-10-02", 1}, {"new", "2026-11-01", 1},
		{"pfra", "2027-01-01", 1},
	} {
		for range set.cards {
			added = append(added, cardtest.New(func(card *cards.ScryfallCard) {
				card.Set, card.SetName, card.ReleasedAt = set.code, strings.ToUpper(set.code), set.day
			}))
		}
	}
	cardtest.Insert(t, db, added...)
	change(t, db, `INSERT INTO sets (code, name, released_at, release_code) VALUES
		('fra', 'Reality Fracture', '2026-10-02', 'fra'), ('frc', 'frc', NULL, 'fra'), ('pfra', 'pfra', NULL, 'fra'),
		('tfra', 'tfra', NULL, 'fra')`)
	codes := func() []string {
		var codes []string
		for _, set := range listSets(t, db) {
			codes = append(codes, set.Release.Code+" "+set.Code)
		}
		return codes
	}
	expect(t, "with the main set", codes(), []string{"new new", "fra fra", "fra frc", "fra tfra", "fra pfra"})

	change(t, db, "DELETE FROM cards WHERE set_code = 'fra'")
	expect(t, "without cards from the main set", codes(), []string{"new new", "fra frc", "fra tfra", "fra pfra"})
	want := cards.Release{Code: "fra", Name: "Reality Fracture", ReleasedAt: "2026-10-02"}
	if got := listSets(t, db)[1].Release; got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestListSetsShowsTheMostValuableOwnedCard(t *testing.T) {
	db := storetest.New(t)
	priced := func(name, price string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Set, card.Prices = name, "blc", cardtest.Prices("eur", price)
		})
	}
	cheap, medium := priced("Cheap", "0.10"), priced("Medium", "1.10")
	cardtest.Insert(t, db, cheap, medium, priced("Valuable", "99.00"))
	change(t, db, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		SELECT 0, id, 'nonfoil', 'en', 'good', 2 FROM cards WHERE id = ANY ($1)`, []string{cheap.ID, medium.ID})
	set := listSets(t, db)[0]
	if set.Cards != 3 || set.Owned != 2 || set.Cover == nil || set.Cover.Name != "Medium" {
		t.Errorf("got %+v with the cover %+v", set, set.Cover)
	}
}
