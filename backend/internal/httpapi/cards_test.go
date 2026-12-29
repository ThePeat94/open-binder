package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/httpapi"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

type fakeImporter struct{ starts int }

func (f *fakeImporter) Start() { f.starts++ }

func (f *fakeImporter) Status(context.Context) (cards.ImportStatus, error) {
	return cards.ImportStatus{State: job.Idle, Cards: 7}, nil
}

type fakeLocalNames map[string]string

func (f fakeLocalNames) Find(_ context.Context, cardID, language string) (*string, error) {
	if cardID == "nope" {
		return nil, apperr.NotFound("unknownCard")
	}
	if name, ok := f[language]; ok {
		return &name, nil
	}
	return nil, nil
}

type cardApp struct {
	http.Handler
	importer *fakeImporter
	sample   []cards.ScryfallCard
}

func newCardApp(t *testing.T) cardApp {
	db, sample, importer := storetest.New(t), cardtest.Sample(), &fakeImporter{}
	cardtest.Insert(t, db, sample...)
	return cardApp{httpapi.New(httpapi.Dependencies{
		Log: slog.New(slog.NewTextHandler(io.Discard, nil)), DB: db, Importer: importer,
		LocalNames: fakeLocalNames{"de": "Blitzschlag"},
	}), importer, sample}
}

// expect compares a part of the answer.
func (a cardApp) expect(t *testing.T, method, address string, status int, want string) {
	t.Helper()
	answer := httptest.NewRecorder()
	a.ServeHTTP(answer, httptest.NewRequest(method, "http://localhost"+address, nil))
	if answer.Code != status || !strings.Contains(answer.Body.String(), want) {
		t.Errorf("%s %s: got %d %s, want %d with %s", method, address, answer.Code, answer.Body, status, want)
	}
}

func TestSearchRoute(t *testing.T) {
	app := newCardApp(t)
	answer := httptest.NewRecorder()
	const address = "http://localhost/api/cards?q=c%3Ar&sort=price&desc=true&limit=1"
	app.ServeHTTP(answer, httptest.NewRequest("GET", address, nil))
	var page cards.Page
	if err := json.Unmarshal(answer.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if page.Total != 2 || len(page.Cards) != 1 || page.Cards[0].Name != "Lightning Bolt" {
		t.Errorf("got %+v", page)
	}

	for _, query := range []string{
		"sort=color", "sort=", "limit=5000", "limit=0", "limit=", "limit=1.5", "limit=2&limit=3", "offset=-1", "offset=x",
		"desc=maybe", "desc=", "prints=2", "deck=x", "q=a&q=b", "q=" + strings.Repeat("x", 501),
	} {
		app.expect(t, "GET", "/api/cards?"+query, http.StatusBadRequest, `{"error":{"id":"invalidInput"}}`)
	}
	for _, query := range []string{
		"", "q=", "limit=200", "limit=1e2", "offset=", "desc=YES", "desc=0", "prints=on", "deck=", "deck=9", "color=x",
		"q=" + strings.Repeat("x", 500), "q=%00", "q=o:%ff",
	} {
		app.expect(t, "GET", "/api/cards?"+query, http.StatusOK, `"total":`)
	}
}

func TestCardRoutes(t *testing.T) {
	app := newCardApp(t)
	bolt := "/api/cards/" + app.sample[cardtest.AlphaBolt].ID
	app.expect(t, "GET", bolt, http.StatusOK, `"setCode":"lea"`)
	app.expect(t, "GET", bolt, http.StatusOK, `"tags":[],"entries":[],"decks":[]`)
	app.expect(t, "GET", "/api/cards/nope", http.StatusNotFound, `{"error":{"id":"unknownCard"}}`)
	app.expect(t, "GET", bolt+"/names/de", http.StatusOK, `{"name":"Blitzschlag"}`)
	app.expect(t, "GET", bolt+"/names/fr", http.StatusOK, `{"name":null}`)
	app.expect(t, "GET", bolt+"/names/xx", http.StatusBadRequest, `{"error":{"id":"invalidInput"}}`)
	app.expect(t, "GET", "/api/cards/nope/names/de", http.StatusNotFound, `{"error":{"id":"unknownCard"}}`)
	app.expect(t, "GET", "/api/sets", http.StatusOK, `[{"code":"blc"`)
	app.expect(t, "GET", "/api/nothing", http.StatusNotFound, `{"error":{"id":"notFound"}}`)
	app.expect(t, "POST", "/api/cards", http.StatusNotFound, `{"error":{"id":"notFound"}}`)
}

func TestCardPageShowsWhatThePersonHas(t *testing.T) {
	app := newCardApp(t)
	alpha, other := app.sample[cardtest.AlphaBolt].ID, app.sample[cardtest.Bolt].ID
	for address, body := range map[string]string{
		"/api/entries":     `{"cardId":"` + other + `","quantity":3}`,
		"/api/tags/change": `{"changes":[{"tag":"Burn","isSet":true,"cardIds":["` + other + `"]}]}`,
		"/api/decks":       `{"name":"Red","text":"2 Lightning Bolt"}`,
	} {
		answer := httptest.NewRecorder()
		app.ServeHTTP(answer, httptest.NewRequest("POST", "http://localhost"+address, strings.NewReader(body)))
		if answer.Code >= 300 {
			t.Fatalf("%s: got %d %s", address, answer.Code, answer.Body)
		}
	}
	for _, want := range []string{`"tags":["Burn"]`, `"quantity":3`, `"name":"Red"`} {
		app.expect(t, "GET", "/api/cards/"+alpha, http.StatusOK, want)
	}
}

func TestImportRoutes(t *testing.T) {
	app := newCardApp(t)
	app.expect(t, "GET", "/api/import", http.StatusOK, `"state":"idle"`)

	for _, test := range []struct {
		header, site string
		want         int
	}{
		{"Sec-Fetch-Site", "cross-site", http.StatusForbidden},
		{"Sec-Fetch-Site", "same-site", http.StatusForbidden},
		{"Sec-Fetch-Site", "same-origin", http.StatusAccepted},
		// Older browsers only name the site.
		{"Origin", "https://other.example.com", http.StatusForbidden},
		{"Origin", "http://localhost", http.StatusAccepted},
	} {
		app.importer.starts = 0
		request := httptest.NewRequest("POST", "http://localhost/api/import", nil)
		request.Header.Set(test.header, test.site)
		answer := httptest.NewRecorder()
		app.ServeHTTP(answer, request)
		if isStarted := app.importer.starts == 1; answer.Code != test.want || isStarted != (test.want == http.StatusAccepted) {
			t.Errorf("%s: got %d, started %t", test.site, answer.Code, isStarted)
		}
	}
}
