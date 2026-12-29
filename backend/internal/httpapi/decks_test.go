package httpapi_test

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/httpapi"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

// deckClient sends requests to an app with the sample cards.
type deckClient struct {
	*testing.T
	handler http.Handler
	bolt    string
}

func newDeckClient(t *testing.T, more ...cards.ScryfallCard) deckClient {
	t.Helper()
	db, sample := storetest.New(t), cardtest.Sample()
	cardtest.Insert(t, db, append(sample, more...)...)
	handler := httpapi.New(httpapi.Dependencies{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), DB: db})
	return deckClient{t, handler, sample[cardtest.Bolt].ID}
}

func (c deckClient) send(method, address, body string) *httptest.ResponseRecorder {
	c.Helper()
	response := httptest.NewRecorder()
	c.handler.ServeHTTP(response, httptest.NewRequest(method, "http://localhost"+address, strings.NewReader(body)))
	return response
}

// expect checks the status and the fields that are named in want.
func (c deckClient) expect(method, address, body string, status int, want string) {
	c.Helper()
	response := c.send(method, address, body)
	if response.Code != status {
		c.Fatalf("%s %s: got the status %d with %s", method, address, response.Code, response.Body)
	}
	var got, fields map[string]json.RawMessage
	if err := json.Unmarshal([]byte(want), &fields); err != nil {
		c.Fatal(err)
	}
	if err := json.Unmarshal(response.Body.Bytes(), &got); err != nil {
		c.Fatal(err)
	}
	for name, value := range fields {
		if string(got[name]) != string(value) {
			c.Errorf("%s %s: got %s = %s, want %s", method, address, name, got[name], value)
		}
	}
}

func TestDeckRoutes(t *testing.T) {
	c := newDeckClient(t)
	c.expect("POST", "/api/decks", `{"name": " Burn ", "labels": [" Fun "]}`, 201,
		`{"id":1,"name":"Burn","format":null,"built":false,"note":"","labels":["Fun"],"pinned":false,"archived":false,`+
			`"coverCardId":null,"added":0,"problems":[],"changes":[]}`)
	c.expect("GET", "/api/decks/1", "", 200,
		`{"cover":null,"colors":[],"commanders":[],"problems":[],"list":[],"needs":[]}`)
	changes := fmt.Sprintf(`{"changes":[{"cardId":%q,"section":"main","quantity":4}]}`, c.bolt)
	c.expect("POST", "/api/decks/1/cards", changes, 200, `{"cards":4,"commanders":[],"problems":[]}`)
	c.expect("PATCH", "/api/decks/1", `{"format":"pauper"}`, 200, `{"name":"Burn","format":"pauper"}`)
	withCover := fmt.Sprintf(`{"format":null,"coverCardId":%q}`, c.bolt)
	c.expect("PATCH", "/api/decks/1", withCover, 200, withCover)
	c.expect("PATCH", "/api/decks/1", `{"built":false}`, 200, withCover)
	c.expect("PATCH", "/api/decks/1", `{"coverCardId":"gone"}`, 404, `{"error":{"id":"unknownCard"}}`)
	c.expect("PATCH", "/api/decks/1", `{"coverCardId":null}`, 200, `{"coverCardId":null}`)
	c.expect("POST", "/api/decks/1/copy", `{"name":"Burn 2"}`, 201, `{"id":2,"name":"Burn 2"}`)
	c.expect("POST", "/api/decks/1/copies", `{"copies":[]}`, 200, `{"added":0,"leftOut":0,"changes":[]}`)
	c.expect("POST", "/api/decks/1/import", `{"text":"1 Lightning Bolt","replace":true}`, 200,
		`{"added":1,"problems":[]}`)
	if response := c.send("DELETE", "/api/decks/1", ""); response.Code != 204 || response.Body.Len() != 0 {
		t.Errorf("deleting gives %d with %s", response.Code, response.Body)
	}
	c.expect("GET", "/api/decks/1", "", 404, `{"error":{"id":"deckGone"}}`)

	var list []struct{ ID, Cards int }
	if err := json.Unmarshal(c.send("GET", "/api/decks", "").Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].ID != 2 || list[0].Cards != 4 {
		t.Errorf("got the decks %+v", list)
	}
}

func TestDeckRoutesRejectInvalidInput(t *testing.T) {
	c := newDeckClient(t)
	c.expect("POST", "/api/decks", `{"name":"Burn"}`, 201, `{"id":1}`)
	long := strings.Repeat("a", 81)
	for _, test := range []struct{ method, address, body string }{
		{"POST", "/api/decks", `{"name":" "}`},
		{"POST", "/api/decks", `{"name":"` + long + `"}`},
		{"POST", "/api/decks", `{}`},
		{"POST", "/api/decks", `{"name":"Burn","built":null}`},
		{"POST", "/api/decks", `{"name":"Burn","text":null}`},
		{"POST", "/api/decks", `{"name":"Burn","text":"` + strings.Repeat("a", 200_001) + `"}`},
		{"GET", "/api/decks/first", ``},
		{"PATCH", "/api/decks/1", `{"format":"poker"}`},
		{"PATCH", "/api/decks/1", `{"name":null}`},
		{"PATCH", "/api/decks/1", `{"labels":[" "]}`},
		{"PATCH", "/api/decks/1", `{"labels":["` + long[:41] + `"]}`},
		{"PATCH", "/api/decks/1", `{"labels":["a","a","a","a","a","a","a","a","a","a","a","a","a"]}`},
		{"PATCH", "/api/decks/1", `{"note":"` + strings.Repeat("a", 2001) + `"}`},
		{"POST", "/api/decks/1/copy", `{"name":""}`},
		{"POST", "/api/decks/1/cards", `{"changes":[]}`},
		{"POST", "/api/decks/1/cards", `{"changes":[{"cardId":"x","section":"main","quantity":0}]}`},
		{"POST", "/api/decks/1/cards", `{"changes":[{"cardId":"x","section":"main","quantity":10000}]}`},
		{"POST", "/api/decks/1/cards", `{"changes":[{"cardId":"x","section":"main","quantity":-10000}]}`},
		{"POST", "/api/decks/1/cards", `{"changes":[{"cardId":"x","section":"main","quantity":1.5}]}`},
		{"POST", "/api/decks/1/cards", `{"changes":[{"cardId":"x","section":"hand","quantity":1}]}`},
		{"POST", "/api/decks/1/copies", `{}`},
		{"POST", "/api/decks/1/copies", `{"copies":[{"cardId":"x","quantity":0}]}`},
		{"POST", "/api/decks/1/import", `{"text":""}`},
		{"POST", "/api/decks/1/import", `{"text":"1 Sol Ring","replace":"yes"}`},
	} {
		if response := c.send(test.method, test.address, test.body); response.Code != 400 ||
			!strings.Contains(response.Body.String(), `"invalidInput"`) {
			t.Errorf("%s %s with %.80s gives %d %s", test.method, test.address, test.body, response.Code, response.Body)
		}
	}
}

func TestDeckTakesThousandsOfCardsAndGivesThemBack(t *testing.T) {
	many := make([]cards.ScryfallCard, 6000)
	for index := range many {
		many[index] = cardtest.New(nil)
	}
	c := newDeckClient(t, many...)
	c.expect("POST", "/api/decks", `{"name":"Everything"}`, 201, `{"id":1}`)

	copies, changes := make([]string, len(many)), make([]string, len(many))
	for index, card := range many {
		quantity := 1
		if index == 0 {
			quantity = 1500
		}
		copies[index] = fmt.Sprintf(`{"cardId":%q,"quantity":%d}`, card.ID, quantity)
		changes[index] = fmt.Sprintf(`{"cardId":%q,"section":"main","quantity":%d}`, card.ID, -quantity)
	}
	body := `{"copies":[` + strings.Join(copies, ",") + `]}`
	c.expect("POST", "/api/decks/1/copies", body, 200, `{"added":7499,"leftOut":0}`)
	body = `{"changes":[` + strings.Join(changes, ",") + `]}`
	c.expect("POST", "/api/decks/1/cards", body, 200, `{"cards":0,"list":[]}`)
}
