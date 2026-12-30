package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/scan"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

func post(handler http.Handler, path, body string) *httptest.ResponseRecorder {
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "http://localhost"+path, strings.NewReader(body)))
	return recorder
}

func TestArtworksNeedCardDataFirst(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardtest.Named("Bolt"))
	if err := store.SetMeta(t.Context(), db, "cards_incomplete", "true"); err != nil {
		t.Fatal(err)
	}
	ctx, stop := context.WithCancel(t.Context())
	stop()
	handler := New(Dependencies{Artworks: scan.NewArtworks(ctx, slog.New(slog.DiscardHandler), db, http.DefaultClient, 0)})

	want := `{"state":"idle","percent":0,"error":null,"artworks":0,"hashed":0,"skipped":0,"needsCardData":true}`
	if got := visit(handler, "/api/scan/artworks"); got.Code != http.StatusOK || got.Body.String() != want {
		t.Errorf("got %d %s", got.Code, got.Body)
	}
	refused := post(handler, "/api/scan/artworks", "")
	if refused.Code != http.StatusConflict || refused.Body.String() != `{"error":{"id":"updateCardsFirst"}}` {
		t.Errorf("got %d %s", refused.Code, refused.Body)
	}
	if err := store.DeleteMeta(t.Context(), db, "cards_incomplete"); err != nil {
		t.Fatal(err)
	}
	if got := post(handler, "/api/scan/artworks", ""); got.Code != http.StatusAccepted {
		t.Errorf("got %d %s", got.Code, got.Body)
	}
}

type fakeScanner struct {
	Artworks
	hashes []string
}

func (f *fakeScanner) Match(_ context.Context, hashes []string) (scan.Result, error) {
	f.hashes = hashes
	return scan.Result{Confidence: scan.None, Candidates: []*scan.Candidate{}}, nil
}

func TestScanOnlyAcceptsHashes(t *testing.T) {
	hash := strings.Repeat("0123456789abcdef", 4)
	list := func(hashes ...string) string { return `{"hashes":["` + strings.Join(hashes, `","`) + `"]}` }
	many := make([]string, maxHashes+1)
	for index := range many {
		many[index] = hash
	}
	scanner := &fakeScanner{}
	handler := New(Dependencies{Artworks: scanner})

	for _, body := range []string{list(hash), list(many[1:]...)} {
		answer := post(handler, "/api/scan", body)
		if answer.Code != http.StatusOK || answer.Body.String() != `{"confidence":"none","candidates":[]}` {
			t.Errorf("got %d %s for %s", answer.Code, answer.Body, body)
		}
	}
	if len(scanner.hashes) != maxHashes || scanner.hashes[0] != hash {
		t.Errorf("the scanner got %v", scanner.hashes)
	}
	for _, body := range []string{
		"", "{}", `{"hashes":[]}`, `{"hashes":[null]}`, `{"hashes":"` + hash + `"}`, list("abc"), list(hash + "0"),
		list(strings.ToUpper(hash)), list(many...),
	} {
		answer := post(handler, "/api/scan", body)
		if answer.Code != http.StatusBadRequest || answer.Body.String() != `{"error":{"id":"invalidInput"}}` {
			t.Errorf("got %d %s for %s", answer.Code, answer.Body, body)
		}
	}
}
