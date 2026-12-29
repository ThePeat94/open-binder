package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

const (
	maxBody = 1 << 20
	// maxListBody is enough for the exports of other apps.
	maxListBody = 20 << 20
)

func send(w http.ResponseWriter, status int, body any) error {
	encoded, err := json.Marshal(body)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, err = w.Write(encoded)
	return err
}

func sendNothing(w http.ResponseWriter) error {
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// input is a body that knows whether it is valid. It may also clean itself up, for example trim a name.
type input interface{ IsValid() bool }

// read decodes and checks the body of a request.
func read(r *http.Request, limit int64, body input) error {
	content, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		return err
	}
	if int64(len(content)) > limit {
		return apperr.New(http.StatusRequestEntityTooLarge, "invalidInput", nil)
	}
	isNull := string(bytes.TrimSpace(content)) == "null"
	if isNull || json.Unmarshal(content, body) != nil || !body.IsValid() {
		return apperr.InvalidInput()
	}
	return nil
}

func pathID(r *http.Request) (int, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 32)
	if err != nil {
		return 0, apperr.InvalidInput()
	}
	return int(id), nil
}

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
