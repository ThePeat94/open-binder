package httpapi

import (
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/prices"
)

var moverPeriods = []int{7, 30, 90}

func (s *server) priceRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/prices/cards/{id}", s.handle(s.readPriceHistory))
	mux.Handle("GET /api/prices/value", s.handle(s.readValue))
	mux.Handle("GET /api/prices/movers", s.handle(s.readMovers))
	mux.Handle("GET /api/prices/backfill", s.handle(s.backfillStatus))
	mux.Handle("POST /api/prices/backfill", s.handle(s.startBackfill))
}

func (s *server) readPriceHistory(w http.ResponseWriter, r *http.Request) error {
	history, err := prices.ReadHistory(r.Context(), s.DB, r.PathValue("id"))
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, history)
}

func (s *server) readValue(w http.ResponseWriter, r *http.Request) error {
	q := newQuery(r)
	collection := q.optionalNumber("collection")
	if err := q.err(); err != nil {
		return err
	}
	value, err := prices.ReadValue(r.Context(), s.DB, collection)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, value)
}

func (s *server) readMovers(w http.ResponseWriter, r *http.Request) error {
	q := newQuery(r)
	search := prices.MoversSearch{
		Collection: q.optionalNumber("collection"),
		Days:       q.number("days", moverPeriods[0], moverPeriods[0], moverPeriods[len(moverPeriods)-1]),
		ByAmount:   q.oneOf("by", []string{"percent", "amount"}, "percent") == "amount",
		Min:        q.decimal("min", 1),
		Limit:      q.number("limit", 10, 1, 50),
	}
	q.isInvalid = q.isInvalid || !slices.Contains(moverPeriods, search.Days)
	if err := q.err(); err != nil {
		return err
	}
	movers, err := prices.ReadMovers(r.Context(), s.DB, search)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, movers)
}

func (s *server) backfillStatus(w http.ResponseWriter, r *http.Request) error {
	status, err := s.Backfill.Status(r.Context())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, status)
}

func (s *server) startBackfill(w http.ResponseWriter, r *http.Request) error {
	s.Backfill.Start()
	status, err := s.Backfill.Status(r.Context())
	if err != nil {
		return err
	}
	return send(w, http.StatusAccepted, status)
}

// decimal reads a number that is not negative. An empty one counts as 0.
func (q *query) decimal(key string, fallback float64) float64 {
	if !q.values.Has(key) {
		return fallback
	}
	text := strings.TrimSpace(q.values.Get(key))
	if text == "" {
		return 0
	}
	number, err := strconv.ParseFloat(text, 64)
	q.isInvalid = q.isInvalid || err != nil || math.IsNaN(number) || math.IsInf(number, 0) || number < 0
	return number
}
