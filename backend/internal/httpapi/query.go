package httpapi

import (
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/ThePeat94/open-binder/internal/apperr"
)

const (
	maxSearch = 500
	maxPage   = 200
	usualPage = 60
)

// query reads the parameters of an address and remembers whether one of them was not valid.
type query struct {
	values    url.Values
	isInvalid bool
}

func newQuery(r *http.Request) *query { return &query{values: r.URL.Query()} }

// has also finds parameters that are there twice, which is never valid.
func (q *query) has(key string) bool {
	q.isInvalid = q.isInvalid || len(q.values[key]) > 1
	return q.values.Has(key)
}

func (q *query) err() error {
	if q.isInvalid {
		return apperr.InvalidInput()
	}
	return nil
}

func (q *query) text(key string, limit int) string {
	if !q.has(key) {
		return ""
	}
	value := q.values.Get(key)
	q.isInvalid = q.isInvalid || utf8.RuneCountInString(value) > limit
	return value
}

func (q *query) oneOf(key string, allowed []string, fallback string) string {
	if !q.has(key) {
		return fallback
	}
	value := q.values.Get(key)
	q.isInvalid = q.isInvalid || !slices.Contains(allowed, value)
	return value
}

func (q *query) flag(key string, fallback bool) bool {
	if !q.has(key) {
		return fallback
	}
	switch strings.ToLower(q.values.Get(key)) {
	case "true", "1", "yes", "on", "y", "enabled":
		return true
	case "false", "0", "no", "off", "n", "disabled":
		return false
	}
	q.isInvalid = true
	return false
}

func (q *query) number(key string, fallback, smallest, largest int) int {
	if number := q.optionalNumber(key); number != nil {
		q.isInvalid = q.isInvalid || *number < smallest || *number > largest
		return *number
	}
	return fallback
}

func (q *query) optionalNumber(key string) *int {
	if !q.has(key) {
		return nil
	}
	text := strings.TrimSpace(q.values.Get(key))
	if text == "" {
		return new(0)
	}
	number, err := strconv.ParseFloat(text, 64)
	if err != nil || number != math.Trunc(number) || math.Abs(number) > math.MaxInt32 {
		q.isInvalid = true
		return nil
	}
	return new(int(number))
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
