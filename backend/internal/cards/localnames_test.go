package cards_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	samePrinting   = "/cards/m13/170/de"
	otherPrintings = "/cards/search?q=oracleid:o1 lang:de&unique=prints"
)

// localNamesFixture has a fake Scryfall that only knows the given addresses.
type localNamesFixture struct {
	*testing.T
	db     *pgxpool.Pool
	client *http.Client
	names  *cards.LocalNames

	mu      sync.Mutex
	answers map[string]string
	asked   []string
}

func setupLocalNames(t *testing.T, answers map[string]string) *localNamesFixture {
	f := &localNamesFixture{T: t, db: storetest.New(t), answers: answers}
	cardtest.Insert(t, f.db, cardtest.New(func(card *cards.ScryfallCard) {
		card.ID, card.OracleID, card.Name, card.Set, card.CollectorNumber = "farseek", "o1", "Farseek", "m13", "170"
	}))
	upstream := httptest.NewServer(f)
	t.Cleanup(upstream.Close)
	client, err := download.NewClient(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}
	f.client = client
	f.names = cards.NewLocalNames(f.db, client).WithoutPauses()
	return f
}

func (f *localNamesFixture) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	defer f.mu.Unlock()
	path := r.URL.Path[len("/api.scryfall.com"):]
	if query := r.URL.Query(); len(query) > 0 {
		path += "?q=" + query.Get("q") + "&unique=" + query.Get("unique")
	}
	f.asked = append(f.asked, path)
	answer, ok := f.answers[path]
	if !ok {
		w.WriteHeader(http.StatusNotFound)
	} else if answer == "" {
		w.WriteHeader(http.StatusInternalServerError)
	}
	_, _ = w.Write([]byte(answer))
}

func (f *localNamesFixture) expect(want string) {
	f.Helper()
	name, err := f.names.Find(f.Context(), "farseek", "de")
	if err != nil || textOf(name) != want {
		f.Errorf("got %s, %v, want %s", textOf(name), err, want)
	}
}

func (f *localNamesFixture) expectAsked(want ...string) {
	f.Helper()
	if !slices.Equal(f.asked, want) {
		f.Errorf("asked for %q, want %q", f.asked, want)
	}
}

func (f *localNamesFixture) expectStatus(cardID string, want int) {
	f.Helper()
	name, err := f.names.Find(f.Context(), cardID, "de")
	if known, ok := apperr.As(err); !ok || known.Status != want {
		f.Errorf("got %s, %v, want status %d", textOf(name), err, want)
	}
}

func TestLocalNameIsAskedForOnce(t *testing.T) {
	f := setupLocalNames(t, map[string]string{samePrinting: `{"printed_name": "Weitsicht"}`})
	var both sync.WaitGroup
	for range 2 {
		both.Go(func() { f.expect("Weitsicht") })
	}
	both.Wait()
	f.expect("Weitsicht")
	f.expectAsked(samePrinting)
}

func TestLocalNameIsLookedUpForOthersWhenTheFirstHasLeft(t *testing.T) {
	f := setupLocalNames(t, map[string]string{samePrinting: `{"printed_name": "Weitsicht"}`})
	ctx, leave := context.WithCancel(t.Context())
	leave()
	f.mu.Lock() // Scryfall takes its time.
	if _, err := f.names.Find(ctx, "farseek", "de"); !errors.Is(err, context.Canceled) {
		t.Errorf("got %v after leaving", err)
	}
	f.mu.Unlock()
	f.expect("Weitsicht")
	f.expectAsked(samePrinting)
}

func TestLocalNamesRefuseNewSearchesWhileTooManyAreWaiting(t *testing.T) {
	f := setupLocalNames(t, map[string]string{samePrinting: `{"printed_name": "Weitsicht"}`})
	gone, leave := context.WithCancel(t.Context())
	leave()
	f.mu.Lock() // Scryfall takes its time.
	languages := []string{"de"}
	for number := range cards.MaxWaiting - 1 {
		languages = append(languages, strconv.Itoa(number))
	}
	for _, language := range languages {
		_, _ = f.names.Find(gone, "farseek", language)
	}
	for f.names.Waiting() < cards.MaxWaiting {
		time.Sleep(time.Millisecond)
	}
	soon, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	name, err := f.names.Find(soon, "farseek", "ja")
	if known, ok := apperr.As(err); !ok || known.Status != http.StatusBadGateway {
		t.Errorf("got %s, %v for one more", textOf(name), err)
	}
	var waiting sync.WaitGroup
	waiting.Go(func() { f.expect("Weitsicht") })
	f.mu.Unlock()
	waiting.Wait()
}

func TestLocalNameOfAnotherPrinting(t *testing.T) {
	f := setupLocalNames(t, map[string]string{otherPrintings: `{"data": [{}, {"printed_name": "Weitsicht"}]}`})
	f.expect("Weitsicht")
	f.expectAsked(samePrinting, otherPrintings)
}

func TestLocalNameOfBothSides(t *testing.T) {
	f := setupLocalNames(t, map[string]string{
		samePrinting: `{"card_faces": [{"name": "Fire", "printed_name": "Feuer"}, {"name": "Ice"}]}`,
	})
	f.expect("Feuer // Ice")
}

func TestUnknownLocalNameIsAskedForAfterAMonth(t *testing.T) {
	f := setupLocalNames(t, nil)
	f.expect("nothing")
	f.expect("nothing")
	f.expectAsked(samePrinting, otherPrintings)
	exec(t, f.db, "UPDATE local_names SET checked_at = now() - interval '31 days'")
	f.expect("nothing")
	f.expectAsked(samePrinting, otherPrintings, samePrinting, otherPrintings)
}

func TestLocalNameIsAskedForAgainAfterAFailure(t *testing.T) {
	f := setupLocalNames(t, map[string]string{samePrinting: ""})
	f.expectStatus("farseek", http.StatusBadGateway)
	f.answers[samePrinting] = `{"printed_name": "Weitsicht"}`
	f.expect("Weitsicht")
}

func TestLocalNameWithoutRequest(t *testing.T) {
	f := setupLocalNames(t, nil)
	if name, err := f.names.Find(t.Context(), "farseek", "en"); name != nil || err != nil {
		t.Errorf("got %s, %v for English", textOf(name), err)
	}
	f.expectStatus("nothing", http.StatusNotFound)
	f.expectAsked()
}

func TestLocalNamesPauseBetweenRequests(t *testing.T) {
	f := setupLocalNames(t, map[string]string{otherPrintings: `{"data": [{"printed_name": "Weitsicht"}]}`})
	f.names = cards.NewLocalNames(f.db, f.client)
	start := time.Now()
	f.expect("Weitsicht")
	if took := time.Since(start); took < 100*time.Millisecond {
		t.Errorf("two requests took %s", took)
	}
}
