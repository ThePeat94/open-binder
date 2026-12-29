package prices_test

import (
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
	"github.com/ThePeat94/mtg-deck-tracker/internal/prices"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
	"github.com/jackc/pgx/v5/pgxpool"
)

type fixture struct {
	*testing.T
	db                *pgxpool.Pool
	bolt, ring, penny cards.ScryfallCard
}

func setup(t *testing.T) fixture {
	f := fixture{t, storetest.New(t), cardtest.Named("Bolt"), cardtest.Named("Ring"), cardtest.Named("Penny")}
	cardtest.Insert(t, f.db, f.bolt, f.ring, f.penny)
	return f
}

func (f fixture) exec(sql string, args ...any) {
	f.Helper()
	if _, err := f.db.Exec(f.Context(), sql, args...); err != nil {
		f.Fatal(err)
	}
}

type cardPrice struct {
	card         cards.ScryfallCard
	eur, eurFoil *float64
}

func costs(card cards.ScryfallCard, eur float64) cardPrice { return cardPrice{card: card, eur: &eur} }

// record acts like the card update of that day. Cards that are left out keep their price.
func (f fixture) record(date string, changed ...cardPrice) {
	f.Helper()
	for _, price := range changed {
		f.exec("UPDATE cards SET eur = $1, eur_foil = $2 WHERE id = $3", price.eur, price.eurFoil, price.card.ID)
	}
	if err := store.SetMeta(f.Context(), f.db, "cards_updated_at", date+"T10:00:00Z"); err != nil {
		f.Fatal(err)
	}
	if err := prices.Record(f.Context(), f.db); err != nil {
		f.Fatal(err)
	}
}

func (f fixture) add(collection int, card cards.ScryfallCard, finish string, quantity int) {
	f.Helper()
	f.exec(`INSERT INTO collections (id, name) VALUES ($1, 'Box ' || $1::integer) ON CONFLICT DO NOTHING`, collection)
	f.exec(`
		INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES ($1, $2, $3, 'en', 'near_mint', $4)`, collection, card.ID, finish, quantity)
}

func (f fixture) expect(got any, err error, want string) {
	f.Helper()
	if err != nil {
		f.Fatal(err)
	}
	encoded, err := json.Marshal(got)
	if err != nil {
		f.Fatal(err)
	}
	var gotFields, wantFields any
	if json.Unmarshal(encoded, &gotFields) != nil || json.Unmarshal([]byte(want), &wantFields) != nil {
		f.Fatalf("this is not JSON: %s", want)
	}
	if !reflect.DeepEqual(gotFields, wantFields) {
		f.Errorf("got %s, want %s", encoded, want)
	}
}

func (f fixture) expectHistory(card cards.ScryfallCard, want string) {
	f.Helper()
	history, err := prices.ReadHistory(f.Context(), f.db, card.ID)
	f.expect(history, err, want)
}

func (f fixture) expectValue(collection *int, want string) {
	f.Helper()
	value, err := prices.ReadValue(f.Context(), f.db, collection)
	f.expect(value, err, want)
}

func TestHistoryStartsWithTheFirstPrice(t *testing.T) {
	f := setup(t)
	f.expectHistory(f.bolt, `{"days": [], "series": []}`)
	f.record("2026-12-20", costs(f.ring, 1))
	f.expectHistory(f.bolt, `{"days": [], "series": []}`)
	f.record("2026-12-21", costs(f.bolt, 2.5))
	f.record("2026-12-23", cardPrice{f.bolt, nil, new(9.99)})
	f.expectHistory(f.bolt, `{
		"days": ["2026-12-21", "2026-12-23"],
		"series": [{"finish": "nonfoil", "prices": [2.5, null]}, {"finish": "foil", "prices": [null, 9.99]}]
	}`)
}

func TestValueByFinishAndCollection(t *testing.T) {
	f := setup(t)
	f.add(1, f.bolt, "nonfoil", 3)
	f.add(1, f.bolt, "foil", 1)
	f.add(2, f.ring, "nonfoil", 1)
	f.expectValue(nil, `{"days": [], "values": [], "cards": 5, "unpriced": 5}`)
	f.record("2026-12-20", costs(f.ring, 7), cardPrice{f.bolt, new(1.0), new(10.0)})
	f.record("2026-12-21", cardPrice{f.bolt, new(2.0), new(10.0)})
	f.expectValue(new(1), `{"days": ["2026-12-20", "2026-12-21"], "values": [13, 16], "cards": 4, "unpriced": 0}`)
	f.expectValue(nil, `{"days": ["2026-12-20", "2026-12-21"], "values": [20, 23], "cards": 5, "unpriced": 0}`)
	f.expectValue(new(3), `{"days": [], "values": [], "cards": 0, "unpriced": 0}`)
}

func TestValueWithoutUnpricedCards(t *testing.T) {
	f := setup(t)
	f.add(1, f.bolt, "nonfoil", 2)
	f.add(1, f.ring, "nonfoil", 1)
	f.record("2026-12-20", costs(f.bolt, 1.15), costs(f.ring, 30))
	f.record("2026-12-21", costs(f.bolt, 1.2), cardPrice{card: f.ring})
	f.expectValue(nil, `{"days": ["2026-12-20", "2026-12-21"], "values": [2.3, 2.4], "cards": 3, "unpriced": 1}`)
}

func TestValueDoesNotJumpWhenPricesAreMissing(t *testing.T) {
	f := setup(t)
	f.add(1, f.bolt, "nonfoil", 1)
	f.add(1, f.ring, "nonfoil", 1)
	f.record("2026-12-20", costs(f.bolt, 1))
	f.record("2026-12-21", costs(f.ring, 50))
	f.record("2026-12-22", cardPrice{card: f.ring})
	f.record("2026-12-23", costs(f.ring, 51))
	value, err := prices.ReadValue(t.Context(), f.db, nil)
	f.expect(value.Values, err, `[51, 51, 52, 52]`)
}

func TestMovers(t *testing.T) {
	f := setup(t)
	f.record("2026-11-20", cardPrice{f.bolt, new(1.0), new(40.0)}, costs(f.ring, 20), costs(f.penny, 0.02))
	f.record("2026-12-15", cardPrice{f.bolt, new(1.5), new(40.0)})
	f.record("2026-12-23", cardPrice{f.bolt, new(3.0), new(30.0)}, costs(f.ring, 25), costs(f.penny, 0.2))
	f.add(1, f.bolt, "nonfoil", 4)
	f.add(1, f.bolt, "foil", 1)
	f.add(2, f.ring, "nonfoil", 1)
	f.add(2, f.penny, "nonfoil", 1)

	const (
		bolt     = "4 Bolt nonfoil: 1 -> 3, 2 or 200 %"
		foilBolt = "1 Bolt foil: 40 -> 30, -10 or -25 %"
		ring     = "1 Ring nonfoil: 20 -> 25, 5 or 25 %"
		penny    = "1 Penny nonfoil: 0.02 -> 0.2, 0.18 or 900 %"
	)
	for _, test := range []struct {
		name          string
		search        prices.MoversSearch
		from          string
		gains, losses []string
	}{
		{"by percent without cent cards", prices.MoversSearch{Days: 30, Min: 1, Limit: 10},
			"2026-11-20", []string{bolt, ring}, []string{foilBolt}},
		{"by amount", prices.MoversSearch{Days: 30, Min: 1, Limit: 10, ByAmount: true},
			"2026-11-20", []string{ring, bolt}, []string{foilBolt}},
		{"with cent cards", prices.MoversSearch{Days: 30, Limit: 10},
			"2026-11-20", []string{penny, bolt, ring}, []string{foilBolt}},
		{"only the first", prices.MoversSearch{Days: 30, Min: 1, Limit: 1},
			"2026-11-20", []string{bolt}, []string{foilBolt}},
		{"in one collection", prices.MoversSearch{Days: 30, Min: 1, Limit: 10, Collection: new(2)},
			"2026-11-20", []string{ring}, []string{}},
		{"since the recorded day that is closest to the period", prices.MoversSearch{Days: 7, Min: 1, Limit: 10},
			"2026-12-15", []string{"4 Bolt nonfoil: 1.5 -> 3, 1.5 or 100 %", ring}, []string{foilBolt}},
	} {
		t.Run(test.name, func(t *testing.T) {
			movers, err := prices.ReadMovers(t.Context(), f.db, test.search)
			if err != nil {
				t.Fatal(err)
			}
			if *movers.From != test.from || *movers.To != "2026-12-23" {
				t.Errorf("compares %s with %s", *movers.From, *movers.To)
			}
			if gains := describe(movers.Gains); !slices.Equal(gains, test.gains) {
				t.Errorf("got gains %q, want %q", gains, test.gains)
			}
			if losses := describe(movers.Losses); !slices.Equal(losses, test.losses) {
				t.Errorf("got losses %q, want %q", losses, test.losses)
			}
		})
	}
}

func describe(movers []prices.Mover) []string {
	texts := make([]string, len(movers))
	for index, mover := range movers {
		texts[index] = fmt.Sprintf("%d %s %s: %v -> %v, %v or %v %%", mover.Quantity, mover.Card.Name, mover.Finish,
			mover.Before, mover.Now, mover.Change, mover.Percent)
	}
	return texts
}

func TestNoMoversOnTheFirstDay(t *testing.T) {
	f := setup(t)
	f.add(1, f.bolt, "nonfoil", 1)
	f.record("2026-12-23", costs(f.bolt, 1))
	movers, err := prices.ReadMovers(t.Context(), f.db, prices.MoversSearch{Days: 7, Min: 1, Limit: 10})
	f.expect(movers, err, `{"from": null, "to": null, "gains": [], "losses": []}`)
}
