package cards_test

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/prices"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	today     = time.Now().UTC().Format(time.DateOnly) + "T00:00:00Z"
	yesterday = time.Now().UTC().AddDate(0, 0, -1).Format(time.DateOnly) + "T10:00:00Z"

	someSets = []cards.ScryfallSet{
		{Code: "blb", Name: "Bloomburrow", ReleasedAt: new("2024-08-02")},
		{Code: "blc", Name: "Bloomburrow Commander", ReleasedAt: new("2024-08-02"), ParentSetCode: "blb"},
	}
)

// fakeScryfall answers with a list of cards and one of sets.
type fakeScryfall struct {
	updatedAt string
	file      []byte
	status    int
	sets      []cards.ScryfallSet
	requests  atomic.Int32
}

func newScryfall(updatedAt string, printed ...cards.ScryfallCard) *fakeScryfall {
	var file bytes.Buffer
	encoder := json.NewEncoder(&file)
	for _, card := range printed {
		_ = encoder.Encode(card)
	}
	return &fakeScryfall{updatedAt: updatedAt, file: file.Bytes(), status: http.StatusOK, sets: someSets}
}

func (f *fakeScryfall) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.requests.Add(1)
	switch r.URL.Path {
	case "/api.scryfall.com/bulk-data/default-cards":
		_ = json.NewEncoder(w).Encode(map[string]any{
			"updated_at": f.updatedAt, "compressed_size": len(f.file),
			"jsonl_download_uri": "https://data.scryfall.io/default-cards.jsonl.gz",
		})
	case "/data.scryfall.io/default-cards.jsonl.gz":
		w.WriteHeader(f.status)
		_, _ = w.Write(f.file)
	case "/api.scryfall.com/sets":
		_ = json.NewEncoder(w).Encode(map[string]any{"object": "list", "data": f.sets})
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

func (f *fakeScryfall) expectRequests(t *testing.T, want int32) {
	t.Helper()
	if got := f.requests.Load(); got != want {
		t.Errorf("got %d requests, want %d", got, want)
	}
}

func newImporter(t *testing.T, db *pgxpool.Pool, scryfall http.Handler) *cards.Importer {
	t.Helper()
	return newLoggingImporter(t, io.Discard, db, scryfall)
}

func newLoggingImporter(t *testing.T, lines io.Writer, db *pgxpool.Pool, scryfall http.Handler) *cards.Importer {
	t.Helper()
	upstream := httptest.NewServer(scryfall)
	t.Cleanup(upstream.Close)
	client, err := download.NewClient(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}
	log := slog.New(slog.NewTextHandler(lines, nil))
	return cards.NewImporter(t.Context(), log, db, client, func(ctx context.Context) error { return prices.Record(ctx, db) })
}

func statusOf(t *testing.T, importer *cards.Importer) cards.ImportStatus {
	t.Helper()
	status, err := importer.Status(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	return status
}

// run answers the status after the import has ended.
func run(t *testing.T, importer *cards.Importer) cards.ImportStatus {
	t.Helper()
	importer.Start()
	for {
		if status := statusOf(t, importer); status.State != job.Running {
			return status
		}
		time.Sleep(time.Millisecond)
	}
}

func load(t *testing.T, db *pgxpool.Pool, scryfall *fakeScryfall) {
	t.Helper()
	if status := run(t, newImporter(t, db, scryfall)); status.State != job.Idle {
		t.Fatalf("the import failed: %v", status.Error)
	}
}

func refresh(t *testing.T, importer *cards.Importer) {
	t.Helper()
	if err := importer.Refresh(t.Context()); err != nil {
		t.Fatal(err)
	}
}

func exec(t *testing.T, db store.DB, sql string, args ...any) {
	t.Helper()
	if _, err := db.Exec(t.Context(), sql, args...); err != nil {
		t.Fatal(err)
	}
}

func setMeta(t *testing.T, db store.DB, key, value string) {
	t.Helper()
	if err := store.SetMeta(t.Context(), db, key, value); err != nil {
		t.Fatal(err)
	}
}

// expectRows compares the only column of a query, for which NULL is an empty text.
func expectRows(t *testing.T, db store.DB, sql string, want ...string) {
	t.Helper()
	rows, err := db.Query(t.Context(), "SELECT coalesce(value::text, '') FROM ("+sql+") AS found (value)")
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || !slices.Equal(got, want) {
		t.Errorf("%s: got %q, %v, want %q", sql, got, err, want)
	}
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

const allSets = "SELECT code || ' ' || release_code FROM sets ORDER BY code"

func TestImport(t *testing.T) {
	for name, isPacked := range map[string]bool{"a gzip file": true, "an unpacked file": false} {
		t.Run(name, func(t *testing.T) {
			scryfall := newScryfall(yesterday, cardtest.Sample()...)
			if isPacked {
				scryfall.file = pack(t, scryfall.file)
			}
			importer := newImporter(t, storetest.New(t), scryfall)
			if status := statusOf(t, importer); status != (cards.ImportStatus{State: job.Idle}) {
				t.Errorf("got %v before the first import", status)
			}
			status := run(t, importer)
			if status.State != job.Idle || status.Percent != 99 || status.Error != nil || status.Cards != 7 ||
				status.DataFrom == nil || *status.DataFrom != yesterday {
				t.Errorf("got %v", status)
			}
		})
	}
}

func TestImportReplacesCards(t *testing.T) {
	db := storetest.New(t)
	stays, owned, inDeck, cover := cardtest.Named("Stays"), cardtest.Named("Owned"), cardtest.Named("In deck"),
		cardtest.Named("Cover")
	load(t, db, newScryfall(yesterday, cardtest.Named("Old"), stays, owned, inDeck, cover))
	exec(t, db, `
		INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (0, $1, 'nonfoil', 'en', 'near_mint', 1)`, owned.ID)
	exec(t, db, "INSERT INTO decks (name, cover_card_id) VALUES ('Deck', $1)", cover.ID)
	exec(t, db, "INSERT INTO deck_cards SELECT id, 'main', $1, 1 FROM decks", inDeck.ID)

	digital := cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.Games = "Digital", []string{"arena"} })
	stays.Rarity = "mythic"
	load(t, db, newScryfall(today, stays, cardtest.Named("New"), cardtest.Named("Newer"), digital))
	expectRows(t, db, "SELECT name || ' ' || rarity FROM cards ORDER BY name",
		"Cover common", "In deck common", "New common", "Newer common", "Owned common", "Stays mythic")
}

func TestImportWritesOnlyChangedCards(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	load(t, db, newScryfall(yesterday, sample...))
	exec(t, db, "CREATE TABLE before AS SELECT id, xmin::text AS version FROM cards")
	sample[cardtest.AlphaBolt].Prices = cardtest.Prices("eur", "413.00")
	load(t, db, newScryfall(today, sample...))
	expectRows(t, db, "SELECT eur FROM cards JOIN before USING (id) WHERE cards.xmin::text <> version", "413")
}

func TestImportKnowsWhenSetsStarted(t *testing.T) {
	db := storetest.New(t)
	released := func(name, day string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.ReleasedAt = name, day })
	}
	promo, first := released("Promo", "2024-01-05"), released("First", "2024-02-01")
	second := released("Second", "2024-03-01")
	load(t, db, newScryfall(yesterday, promo, first, second))
	expectRows(t, db, "SELECT DISTINCT set_day FROM cards", "2024-01-05")

	load(t, db, newScryfall(today, first, second))
	expectRows(t, db, "SELECT DISTINCT set_day FROM cards", "2024-02-01")

	exec(t, db, `
		INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		SELECT 0, id, 'nonfoil', 'en', 'near_mint', 1 FROM cards WHERE name = 'First'`)
	load(t, db, newScryfall(today[:11]+"00:00:01Z", second, released("Third", "2024-04-01")))
	expectRows(t, db, "SELECT name || ' ' || set_day FROM cards ORDER BY name",
		"First 2024-02-01", "Second 2024-02-01", "Third 2024-02-01")
}

func TestImportSkipsTheSameData(t *testing.T) {
	db := storetest.New(t)
	scryfall := newScryfall(yesterday, cardtest.Sample()...)
	importer := newImporter(t, db, scryfall)
	run(t, importer)
	scryfall.expectRequests(t, 3)
	run(t, importer)
	scryfall.expectRequests(t, 4)

	setMeta(t, db, "cards_incomplete", "yes")
	run(t, importer)
	scryfall.expectRequests(t, 7)
	run(t, importer)
	scryfall.expectRequests(t, 8)
}

func TestFailedImportKeepsTheCards(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	load(t, db, newScryfall(yesterday, sample...))
	for name, test := range map[string]struct {
		change func(scryfall *fakeScryfall)
		want   string
	}{
		"cut off": {func(scryfall *fakeScryfall) {
			packed := pack(t, scryfall.file)
			scryfall.file = packed[:len(packed)/2]
		}, `{"details":"unexpected EOF","id":"jobFailed"}`},
		"error status": {func(scryfall *fakeScryfall) { scryfall.status = 503 },
			`{"id":"serviceStatus","service":"Scryfall","status":503}`},
		"less than half": {func(scryfall *fakeScryfall) { scryfall.file = newScryfall(today, sample[:3]...).file },
			`{"cards":3,"id":"incompleteCards"}`},
		"nothing": {func(scryfall *fakeScryfall) { scryfall.file = nil }, `{"cards":0,"id":"incompleteCards"}`},
	} {
		t.Run(name, func(t *testing.T) {
			scryfall := newScryfall(today, sample...)
			test.change(scryfall)
			status := run(t, newImporter(t, db, scryfall))
			if status.State != job.Failed || status.Cards != 7 || *status.DataFrom != yesterday {
				t.Errorf("got %s, %d cards from %s", status.State, status.Cards, *status.DataFrom)
			}
			if message, err := json.Marshal(status.Error); err != nil || string(message) != test.want {
				t.Errorf("got %s, %v, want %s", message, err, test.want)
			}
		})
	}
}

func TestImportRunsOnlyOnce(t *testing.T) {
	scryfall := newScryfall(yesterday, cardtest.Sample()...)
	importer := newImporter(t, storetest.New(t), scryfall)
	importer.Start()
	if status := statusOf(t, importer); status.State != job.Running {
		t.Errorf("got %s right after the start", status.State)
	}
	run(t, importer)
	scryfall.expectRequests(t, 3)
}

func TestImportUpdatesTheSets(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	load(t, db, newScryfall(yesterday, sample...))
	expectRows(t, db, allSets, "blb blb", "blc blb")

	inCircle := newScryfall(today, sample...)
	inCircle.sets = []cards.ScryfallSet{
		{Code: "a", Name: "A", ParentSetCode: "b"}, {Code: "b", Name: "B", ParentSetCode: "a"},
	}
	load(t, db, inCircle)
	expectRows(t, db, "SELECT value FROM meta WHERE key = 'cards_updated_at'", today)
	expectRows(t, db, allSets, "blb blb", "blc blb")

	next := newScryfall(today[:11]+"00:00:01Z", sample...)
	next.sets = []cards.ScryfallSet{{Code: "fra", Name: "Reality Fracture", ReleasedAt: new("2026-10-02")}}
	load(t, db, next)
	expectRows(t, db, allSets, "fra fra")
}

func TestImportRecordsThePricesOfEachDay(t *testing.T) {
	db := storetest.New(t)
	bolt, ring := cardtest.Named("Bolt"), cardtest.Named("Ring")
	ring.Prices = cardtest.Prices("eur", "2.00")
	for _, day := range []struct{ updatedAt, price string }{
		{"2026-12-23T10:00:00Z", "1.00"}, {"2026-12-23T22:00:00Z", "1.10"}, {"2026-12-25T10:00:00.123+00:00", ""},
	} {
		bolt.Prices = cardtest.Prices("eur", day.price)
		load(t, db, newScryfall(day.updatedAt, bolt, ring))
	}
	for id, want := range map[string]string{
		bolt.ID: `{"days":["2026-12-23","2026-12-25"],"series":[{"finish":"nonfoil","prices":[1.1,null]}]}`,
		ring.ID: `{"days":["2026-12-23","2026-12-25"],"series":[{"finish":"nonfoil","prices":[2,2]}]}`,
	} {
		history, err := prices.ReadHistory(t.Context(), db, id)
		if err != nil {
			t.Fatal(err)
		}
		if got, err := json.Marshal(history); err != nil || string(got) != want {
			t.Errorf("got %s, %v, want %s", got, err, want)
		}
	}
}

func TestRefreshLeavesTheFirstImportToThePerson(t *testing.T) {
	scryfall := newScryfall(today, cardtest.Sample()...)
	refresh(t, newImporter(t, storetest.New(t), scryfall))
	scryfall.expectRequests(t, 0)
}

func TestRefreshRecordsPricesWithoutDownload(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardtest.Sample()...)
	if err := cards.SaveSets(t.Context(), db, someSets); err != nil {
		t.Fatal(err)
	}
	setMeta(t, db, "cards_updated_at", today)
	scryfall := newScryfall(today)
	refresh(t, newImporter(t, db, scryfall))
	expectRows(t, db, "SELECT source FROM price_days", "scryfall")
	scryfall.expectRequests(t, 0)
}

func TestRefreshLoadsOnlyMissingSets(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardtest.Sample()...)
	setMeta(t, db, "cards_updated_at", today)
	scryfall := newScryfall(today)
	importer := newImporter(t, db, scryfall)
	refresh(t, importer)
	refresh(t, importer)
	expectRows(t, db, allSets, "blb blb", "blc blb")
	scryfall.expectRequests(t, 1)
}

func TestRefreshLoadsNewDataOnceADay(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	load(t, db, newScryfall(yesterday, sample...))
	sameDay := newScryfall(yesterday[:11]+"22:00:00Z", sample...)
	refresh(t, newImporter(t, db, sameDay))
	sameDay.expectRequests(t, 1)

	nextDay := newScryfall(today, sample...)
	importer := newImporter(t, db, nextDay)
	ended := make(chan error)
	for range 2 {
		go func() { ended <- importer.Refresh(t.Context()) }()
	}
	for range 2 {
		if err := <-ended; err != nil {
			t.Error(err)
		}
	}
	refresh(t, importer)
	nextDay.expectRequests(t, 3)
	expectRows(t, db, "SELECT count(*) FROM price_days", "2")
}

func TestRefreshLoadsIncompleteCardsAgain(t *testing.T) {
	db := storetest.New(t)
	card := cardtest.Named("Farseek")
	cardtest.Insert(t, db, card)
	setMeta(t, db, "cards_updated_at", today)
	setMeta(t, db, "cards_incomplete", "yes")
	card.FlavorName = new("Newfound Adventure")

	scryfall := newScryfall(today, card)
	scryfall.status = http.StatusServiceUnavailable
	var lines strings.Builder
	importer := newLoggingImporter(t, &lines, db, scryfall)
	expectLog := func(want string) {
		t.Helper()
		if got := lines.String(); (want == "") != (got == "") || !strings.Contains(got, want) {
			t.Errorf("got the log %q, want %q", got, want)
		}
		lines.Reset()
	}
	refresh(t, importer)
	expectRows(t, db, "SELECT flavor_name FROM cards", "")
	expectLog("503")

	scryfall.status = http.StatusOK
	refresh(t, importer)
	expectRows(t, db, "SELECT flavor_name FROM cards", "Newfound Adventure")
	scryfall.expectRequests(t, 5)
	expectLog(`msg="job finished" job=cards count=1`)
	refresh(t, importer)
	scryfall.expectRequests(t, 5)
	expectLog("")
}

func TestOnlyTheLogShowsAFailedRefresh(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardtest.Sample()...)
	setMeta(t, db, "cards_updated_at", yesterday)
	var lines strings.Builder
	importer := newLoggingImporter(t, &lines, db, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic(http.ErrAbortHandler)
	}))
	refresh(t, importer)
	if !strings.Contains(lines.String(), "job failed") {
		t.Errorf("got the log %q", lines.String())
	}
	if status := statusOf(t, importer); status.State != job.Idle || status.Error != nil {
		t.Errorf("got %s, %v after a refresh", status.State, status.Error)
	}
	if status := run(t, importer); status.State != job.Failed || status.Error.ID != "serviceUnreachable" {
		t.Errorf("got %s, %v after an import", status.State, status.Error)
	}
}
