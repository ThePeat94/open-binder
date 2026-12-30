package httpapi_test

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/httpapi"
	"github.com/ThePeat94/open-binder/internal/prices"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

func TestPriceRoutes(t *testing.T) {
	db := storetest.New(t)
	client, err := download.NewClient("")
	if err != nil {
		t.Fatal(err)
	}
	handler := httpapi.New(httpapi.Dependencies{DB: db, Backfill: prices.NewBackfill(t.Context(), slog.New(slog.DiscardHandler), db, client)})
	const (
		invalid  = `{"error":{"id":"invalidInput"}}`
		noMovers = `{"from":null,"to":null,"gains":[],"losses":[]}`
		noValue  = `{"days":[],"values":[],"cards":0,"unpriced":0}`
	)
	for _, test := range []struct {
		method, path string
		status       int
		body         string
	}{
		{"GET", "cards/unknown", http.StatusOK, `{"days":[],"series":[]}`},
		{"GET", "movers", http.StatusOK, noMovers},
		{"GET", "movers?days=90&by=amount&min=0.5", http.StatusOK, noMovers},
		{"GET", "movers?collection=0&limit=50&min=", http.StatusOK, noMovers},
		{"GET", "movers?days=8", http.StatusBadRequest, invalid},
		{"GET", "movers?days=week", http.StatusBadRequest, invalid},
		{"GET", "movers?by=name", http.StatusBadRequest, invalid},
		{"GET", "movers?min=-1", http.StatusBadRequest, invalid},
		{"GET", "movers?min=NaN", http.StatusBadRequest, invalid},
		{"GET", "movers?min=1&min=2", http.StatusBadRequest, invalid},
		{"GET", "movers?limit=0", http.StatusBadRequest, invalid},
		{"GET", "movers?limit=51", http.StatusBadRequest, invalid},
		{"GET", "value", http.StatusOK, noValue},
		{"GET", "value?collection=3", http.StatusOK, noValue},
		{"GET", "value?collection=x", http.StatusBadRequest, invalid},
		{"GET", "backfill", http.StatusOK, `{"state":"idle","percent":0,"error":null,"from":null,"missingDays":0}`},
		{"POST", "backfill", http.StatusAccepted, ""},
	} {
		t.Run(test.method+" "+test.path, func(t *testing.T) {
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, httptest.NewRequest(test.method, "http://localhost/api/prices/"+test.path, nil))
			if response.Code != test.status || !strings.Contains(response.Body.String(), test.body) {
				t.Errorf("got %d %s, want %d %s", response.Code, response.Body, test.status, test.body)
			}
		})
	}
}
