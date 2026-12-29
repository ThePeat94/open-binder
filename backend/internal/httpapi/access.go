package httpapi

import (
	"crypto/subtle"
	_ "embed"
	"io"
	"net/http"
	"regexp"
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
)

var (
	//go:embed connect.html
	connectPage string

	publicFiles = regexp.MustCompile(`^/(manifest\.webmanifest|icon[\w-]*\.(svg|png)|deck-tracker\.crt)$`)
)

// requireAccessKey lets only devices in that opened the link with the key once.
func (s *server) requireAccessKey(next http.Handler) http.Handler {
	if s.AccessKey == "" {
		return next
	}
	var keys guard
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie(accessCookie)
		if publicFiles.MatchString(r.URL.Path) || err == nil && s.isAccessKey(cookie.Value) {
			next.ServeHTTP(w, r)
			return
		}
		parameters := r.URL.Query()
		offered := typedKey(parameters.Get("key"))
		if offered != "" && keys.accepts(func() bool { return s.isAccessKey(offered) }) {
			http.SetCookie(w, &http.Cookie{
				Name: accessCookie, Value: s.AccessKey, Path: "/", MaxAge: oneYear,
				HttpOnly: true, Secure: true, SameSite: http.SameSiteLaxMode,
			})
			w.Header().Set("Location", "/")
			w.WriteHeader(http.StatusFound)
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			_ = send(w, http.StatusUnauthorized, map[string]any{"error": apperr.NewMessage("notConnected", nil)})
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = io.WriteString(w, strings.Replace(connectPage, "{hint}", s.whereToFindKey(parameters.Has("key")), 1))
	})
}

func (s *server) isAccessKey(offered string) bool {
	return subtle.ConstantTimeCompare([]byte(offered), []byte(s.AccessKey)) == 1
}

func (s *server) whereToFindKey(isWrong bool) string {
	switch {
	case s.IsHosted && isWrong:
		return "This key is not correct."
	case s.IsHosted:
		return "Enter the key that you were given."
	case isWrong:
		return "This key is not correct. Check it in the terminal on your computer."
	default:
		return "Scan the QR code in the terminal on your computer, or enter the key below it."
	}
}

// guard stops looking at keys for a while after too many wrong ones, so that nobody can guess the right one.
type guard struct {
	mu       sync.Mutex
	failures []time.Time
}

func (g *guard) accepts(isRight func() bool) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.failures = slices.DeleteFunc(g.failures, func(failure time.Time) bool { return time.Since(failure) >= failureWindow })
	if len(g.failures) >= maxFailures {
		return false
	}
	if isRight() {
		return true
	}
	g.failures = append(g.failures, time.Now())
	return false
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
	mux.HandleFunc("GET /deck-tracker.crt", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/x-x509-ca-cert")
		w.Header().Set("Content-Disposition", `attachment; filename="deck-tracker.crt"`)
		_, _ = w.Write(s.Authority)
	})
}
