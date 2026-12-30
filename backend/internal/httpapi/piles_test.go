package httpapi_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

const pile = "/api/piles/0f8c1f4e-5d0b-4c53-9b0e-3a4f6f1f2a01"

func TestPileRoutes(t *testing.T) {
	s := newShelf(t)
	copies := `{"copies": [{"collectionId": 0, "cardId": "BOLT", "finish": "foil", "language": "de", "quantity": 3}]}`
	s.expect("PUT", pile, copies, 204, "")
	s.expect("PUT", pile, copies, 204, "")
	s.expect("GET", "/api/entries/copies", "", 200, `[{"collectionId":0,"cardId":"BOLT","finish":"foil","language":"de",`+
		`"condition":"near_mint","quantity":3}]`)
	s.expect("DELETE", pile, "", 204, "")
	s.expect("DELETE", pile, "", 204, "")
	s.expect("GET", "/api/entries/copies", "", 200, "[]")

	other := strings.Replace(pile, "01", "02", 1)
	s.expect("PUT", other, strings.Replace(copies, "BOLT", "nope", 1), 404, `{"error":{"id":"unknownCard"}}`)
	s.expect("PUT", other, strings.Replace(copies, `"collectionId": 0`, `"collectionId": 7`, 1), 404,
		`{"error":{"id":"collectionGone"}}`)
	s.refuses("PUT", other, `{}`, `{"copies": null}`, `{"copies": [{"cardId": "BOLT"}]}`)
	s.refuses("PUT", "/api/piles/1", copies)
	s.refuses("DELETE", "/api/piles/1", "")
}

func TestAPileCountsOnceWhenAttemptsArriveTogether(t *testing.T) {
	s := newShelf(t)
	server := httptest.NewServer(s.handler)
	defer server.Close()
	body := s.id.Replace(`{"copies": [{"collectionId": 0, "cardId": "BOLT", "quantity": 3},
		{"collectionId": 0, "cardId": "RING"}]}`)
	var attempts sync.WaitGroup
	for attempt := range 40 {
		attempts.Go(func() {
			address := fmt.Sprintf("%s/api/piles/0f8c1f4e-5d0b-4c53-9b0e-%012d", server.URL, attempt%4)
			request, _ := http.NewRequest(http.MethodPut, address, strings.NewReader(body))
			response, err := http.DefaultClient.Do(request)
			if err != nil {
				t.Error(err)
				return
			}
			defer response.Body.Close()
			if response.StatusCode != http.StatusNoContent {
				t.Errorf("got the status %d", response.StatusCode)
			}
		})
	}
	attempts.Wait()
	page := s.send("GET", "/api/entries", "").Body.String()
	if !strings.HasPrefix(page, `{"total":2,"cards":16,`) {
		t.Errorf("got the entries %s", page)
	}
}
