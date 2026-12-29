package httpapi

import (
	"crypto/subtle"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

const (
	accessCookie  = "deck_tracker_key"
	maxFailures   = 20
	failureWindow = time.Minute
	oneYear       = 60 * 60 * 24 * 365
	maxKey        = 100
)

// requireAccessKey only lets devices in that have connected with the key once.
func (s *server) requireAccessKey(next http.Handler) http.Handler {
	if s.AccessKey == "" {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if cookie, err := r.Cookie(accessCookie); err != nil || !s.isAccessKey(cookie.Value) {
			_ = send(w, http.StatusUnauthorized, map[string]any{"error": apperr.NewMessage("notConnected", nil)})
			return
		}
		next.ServeHTTP(w, r)
	})
}

type keyInput struct {
	Key string `json:"key"`
}

func (input *keyInput) IsValid() bool {
	input.Key = typedKey(input.Key)
	return input.Key != "" && len(input.Key) <= maxKey
}

// connect keeps the device connected for a year when it knows the key.
func (s *server) connect(w http.ResponseWriter, r *http.Request) error {
	var input keyInput
	if err := read(r, maxBody, &input); err != nil {
		return err
	}
	if err := s.keys.check(s.isAccessKey(input.Key)); err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: accessCookie, Value: s.AccessKey, Path: "/", MaxAge: oneYear,
		HttpOnly: true, Secure: true, SameSite: http.SameSiteLaxMode,
	})
	return sendNothing(w)
}

func (s *server) isAccessKey(offered string) bool {
	return subtle.ConstantTimeCompare([]byte(offered), []byte(s.AccessKey)) == 1
}

// guard stops looking at keys for a while after too many wrong ones, so that nobody can guess the right one.
type guard struct {
	mu       sync.Mutex
	failures []time.Time
}

func (g *guard) check(isRight bool) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.failures = slices.DeleteFunc(g.failures, func(failure time.Time) bool { return time.Since(failure) >= failureWindow })
	if len(g.failures) >= maxFailures {
		return apperr.New(http.StatusTooManyRequests, "tooManyKeys", nil)
	}
	if !isRight {
		g.failures = append(g.failures, time.Now())
		return apperr.New(http.StatusForbidden, "wrongKey", nil)
	}
	return nil
}

// typedKey also accepts a key with small letters, spaces and dashes.
func typedKey(text string) string {
	return strings.Map(func(letter rune) rune {
		if letter == '-' || unicode.IsSpace(letter) {
			return -1
		}
		return unicode.ToUpper(letter)
	}, text)
}

// authorityRoute offers the certificate that phones have to trust before they can install the app.
func (s *server) authorityRoute(mux *http.ServeMux) {
	if s.Authority == nil {
		return
	}
	mux.HandleFunc("GET /api/deck-tracker.crt", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/x-x509-ca-cert")
		w.Header().Set("Content-Disposition", `attachment; filename="deck-tracker.crt"`)
		_, _ = w.Write(s.Authority)
	})
}
