package prices_test

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
	"github.com/ThePeat94/mtg-deck-tracker/internal/download"
	"github.com/ThePeat94/mtg-deck-tracker/internal/job"
	"github.com/ThePeat94/mtg-deck-tracker/internal/prices"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
)

type backfillFixture struct {
	fixture
	delver, rare cards.ScryfallCard
	identifiers  string
}

func setupBackfill(t *testing.T) backfillFixture {
	named := func(name string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.Prices = name, cardtest.Prices("eur", "2.00") })
	}
	f := backfillFixture{delver: named("Delver // Aberration"), rare: named("Rare")}
	f.fixture = fixture{T: t, db: storetest.New(t), bolt: named("Bolt")}
	cardtest.Insert(t, f.db, f.bolt, f.delver, f.rare)
	f.identifiers = strings.Join([]string{
		"cardKingdomId,mcmId,scryfallId,uuid",
		`1,"2,3",` + f.bolt.ID + ",uuid-bolt",
		",," + f.delver.ID + ",uuid-delver-a",
		",," + f.delver.ID + ",uuid-delver-b",
	}, "\r\n")
	return f
}

// recordOwn gives all cards the same price.
func (f backfillFixture) recordOwn(date string, eur float64) {
	f.Helper()
	f.record(date, costs(f.bolt, eur), costs(f.delver, eur), costs(f.rare, eur))
}

type daily map[string]float64

func cardmarket(currency string, retail map[string]daily) map[string]any {
	dollars := map[string]any{"currency": "USD", "retail": map[string]daily{"normal": {"2026-12-20": 9}}}
	return map[string]any{
		"mtgo":  map[string]any{"cardhoarder": dollars},
		"paper": map[string]any{"cardmarket": map[string]any{"currency": currency, "retail": retail}, "tcgplayer": dollars},
	}
}

func nonfoil(prices daily) map[string]any {
	return cardmarket("EUR", map[string]daily{"normal": prices})
}

func allPrices(t *testing.T, data map[string]any) []byte {
	t.Helper()
	meta := map[string]any{"date": "2026-12-23", "version": "5.3.2+20261223"}
	encoded, err := json.Marshal(map[string]any{"meta": meta, "data": data})
	if err != nil {
		t.Fatal(err)
	}
	return encoded
}

func pack(t *testing.T, content []byte) []byte {
	t.Helper()
	var packed bytes.Buffer
	writer := gzip.NewWriter(&packed)
	_, _ = writer.Write(content)
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return packed.Bytes()
}

func (f backfillFixture) newBackfill(identifiers string, allPrices []byte) *prices.Backfill {
	f.Helper()
	files := map[string][]byte{
		"/mtgjson.com/api/v5/csv/cardIdentifiers.csv.gz": pack(f.T, []byte(identifiers)),
		"/mtgjson.com/api/v5/AllPrices.json.gz":          allPrices,
	}
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", fmt.Sprint(len(files[r.URL.Path])))
		_, _ = w.Write(files[r.URL.Path])
	}))
	f.Cleanup(upstream.Close)
	client, err := download.NewClient(upstream.URL)
	if err != nil {
		f.Fatal(err)
	}
	return prices.NewBackfill(f.Context(), f.db, client)
}

func (f backfillFixture) statusOf(backfill *prices.Backfill) prices.BackfillStatus {
	f.Helper()
	status, err := backfill.Status(f.Context())
	if err != nil {
		f.Fatal(err)
	}
	return status.(prices.BackfillStatus)
}

// run answers the status after the backfill has ended.
func (f backfillFixture) run(backfill *prices.Backfill) prices.BackfillStatus {
	f.Helper()
	backfill.Start()
	for {
		if status := f.statusOf(backfill); status.State != job.Running {
			return status
		}
		time.Sleep(time.Millisecond)
	}
}

func (f backfillFixture) runWith(data map[string]any) {
	f.Helper()
	if status := f.run(f.newBackfill(f.identifiers, allPrices(f.T, data))); status.State != job.Idle {
		f.Fatalf("the backfill failed: %v", status.Error)
	}
}

// expectNonfoil takes texts such as "12-20: 2".
func (f backfillFixture) expectNonfoil(card cards.ScryfallCard, want ...string) {
	f.Helper()
	history, err := prices.ReadHistory(f.Context(), f.db, card.ID)
	if err != nil {
		f.Fatal(err)
	}
	var got []string
	for index, day := range history.Days {
		text := day[5:] + ": none"
		if price := history.Series[0].Prices[index]; price != nil {
			text = fmt.Sprintf("%s: %v", day[5:], *price)
		}
		got = append(got, text)
	}
	if !slices.Equal(got, want) {
		f.Errorf("%s: got %q, want %q", card.Name, got, want)
	}
}

func TestBackfillNeverChangesOwnDays(t *testing.T) {
	f := setupBackfill(t)
	f.recordOwn("2026-12-20", 2)
	f.recordOwn("2026-12-23", 3)
	file := allPrices(t, map[string]any{"uuid-bolt": cardmarket("EUR", map[string]daily{
		"normal": {"2026-12-18": 1, "2026-12-20": 99, "2026-12-21": 2.5, "2026-12-23": 99, "2026-12-24": 99},
		"foil":   {"2026-12-18": 8},
	})})
	backfill := f.newBackfill(f.identifiers, pack(t, file))
	f.expect(f.statusOf(backfill), nil,
		`{"state": "idle", "percent": 0, "error": null, "from": "2026-12-20", "missingDays": 89}`)
	f.expect(f.run(backfill), nil,
		`{"state": "idle", "percent": 99, "error": null, "from": "2026-12-18", "missingDays": 87}`)
	f.expectHistory(f.bolt, `{
		"days": ["2026-12-18", "2026-12-20", "2026-12-21", "2026-12-23"],
		"series": [{"finish": "nonfoil", "prices": [1, 2, 2.5, 3]}, {"finish": "foil", "prices": [8, null, null, null]}]
	}`)
}

func TestBackfillDoesNotInventPrices(t *testing.T) {
	f := setupBackfill(t)
	f.recordOwn("2026-12-20", 2)
	f.recordOwn("2026-12-23", 3)
	f.runWith(map[string]any{
		"uuid-bolt":     nonfoil(daily{"2026-12-21": 5, "2026-12-22": 5}),
		"uuid-delver-a": nonfoil(daily{"2026-12-22": 7}),
		"uuid-delver-b": nonfoil(daily{"2026-12-22": 7}),
	})
	f.expectNonfoil(f.delver, "12-20: 2", "12-21: none", "12-22: 7", "12-23: 3")
	f.expectNonfoil(f.rare, "12-20: 2", "12-21: none", "12-22: none", "12-23: 3")
}

func TestBackfillKeepsOlderBackfilledDays(t *testing.T) {
	f := setupBackfill(t)
	f.recordOwn("2026-12-23", 3)
	f.runWith(map[string]any{"uuid-bolt": nonfoil(daily{"2026-12-20": 1, "2026-12-21": 1})})
	f.runWith(map[string]any{"uuid-bolt": nonfoil(daily{"2026-12-21": 1, "2026-12-22": 2})})
	f.expectNonfoil(f.bolt, "12-20: 1", "12-21: 1", "12-22: 2", "12-23: 3")
}

func TestBackfillIgnoresLeftoverDays(t *testing.T) {
	f := setupBackfill(t)
	f.recordOwn("2026-12-23", 3)
	data, identifiers := map[string]any{}, f.identifiers
	for index := range 20 {
		uuid := fmt.Sprintf("uuid-%d", index)
		data[uuid] = nonfoil(daily{"2026-12-22": 1})
		identifiers += "\n,,scryfall-" + uuid + "," + uuid
	}
	data["uuid-bolt"] = nonfoil(daily{"2026-06-01": 1, "2026-12-22": 1})
	if status := f.run(f.newBackfill(identifiers, allPrices(t, data))); *status.From != "2026-12-22" {
		t.Errorf("starts on %s", *status.From)
	}
}

func TestBackfillShowsNothingOfBrokenDownload(t *testing.T) {
	f := setupBackfill(t)
	f.recordOwn("2026-12-23", 3)
	savedBytes := func() (packed []byte) {
		err := f.db.QueryRow(t.Context(), "SELECT nonfoil FROM price_history WHERE card_id = $1", f.bolt.ID).Scan(&packed)
		if err != nil {
			t.Fatal(err)
		}
		return packed
	}
	before := savedBytes()
	day := nonfoil(daily{"2026-12-20": 1})
	// The names of the cards decide their order in the file.
	data, identifiers := map[string]any{"uuid-bolt": day}, f.identifiers
	for index := range 2000 {
		uuid := fmt.Sprintf("uuid-other-%d", index)
		data[uuid] = day
		identifiers += "\n,,scryfall-" + uuid + "," + uuid
	}
	packed := pack(t, allPrices(t, data))
	status := f.run(f.newBackfill(identifiers, packed[:len(packed)-20]))
	if status.State != job.Failed || status.Error.ID != "incompletePrices" || *status.From != "2026-12-23" {
		t.Errorf("got %s, %v, prices from %s", status.State, status.Error, *status.From)
	}
	if bytes.Equal(savedBytes(), before) {
		t.Error("the broken file has not saved anything, so this test shows nothing")
	}
	f.expectNonfoil(f.bolt, "12-23: 3")
}

func TestBackfillErrors(t *testing.T) {
	f := setupBackfill(t)
	bolt := map[string]daily{"normal": {"2026-12-20": 1}}
	expectError := func(backfill *prices.Backfill, want string) {
		t.Helper()
		if status := f.run(backfill); status.State != job.Failed || status.Error.ID != want {
			t.Errorf("got %s, %v, want %s", status.State, status.Error, want)
		}
	}
	withoutUUIDs := f.newBackfill("id,name\n1,Bolt", allPrices(t, nil))
	expectError(withoutUUIDs, "loadCardsFirst")
	if status := f.statusOf(withoutUUIDs); status.From != nil || status.MissingDays != 0 {
		t.Errorf("got %v before the first cards", status)
	}
	f.recordOwn("2026-12-23", 3)
	expectError(withoutUUIDs, "unknownCardList")

	for name, card := range map[string]any{
		"another currency":  cardmarket("USD", bolt),
		"another structure": map[string]any{"cardmarket": []int{1, 2, 3}},
	} {
		t.Log(name)
		expectError(f.newBackfill(f.identifiers, allPrices(t, map[string]any{"uuid-bolt": card})), "noEuroPrices")
	}
}
