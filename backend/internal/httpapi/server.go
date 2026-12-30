// Package httpapi answers the requests of the interface.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"net/url"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/prices"
	"github.com/ThePeat94/open-binder/internal/scan"
	"github.com/jackc/pgx/v5/pgxpool"
)

type LocalNames interface {
	// Find answers nil when the card has no name in this language.
	Find(ctx context.Context, cardID, language string) (*string, error)
}

// Artworks reads the card pictures and finds cards with them.
type Artworks interface {
	Job[scan.Status]
	Match(ctx context.Context, hashes []string) (scan.Result, error)
}

type Dependencies struct {
	// Version is the commit of the program.
	Version    string
	Log        *slog.Logger
	DB         *pgxpool.Pool
	Importer   Job[cards.ImportStatus]
	Backfill   Job[prices.BackfillStatus]
	Artworks   Artworks
	LocalNames LocalNames
	// AccessKey is empty when only this computer can reach the app.
	AccessKey string
	// IsHosted means that the app runs on a server on the internet instead of the user's own computer.
	IsHosted bool
	// Authority is the certificate that phones have to trust in the network at home, in DER format.
	Authority []byte
}

type server struct{ Dependencies }

func New(dependencies Dependencies) http.Handler {
	s := &server{dependencies}
	data := http.NewServeMux()
	s.cardRoutes(data)
	s.collectionRoutes(data)
	s.entryRoutes(data)
	s.pileRoutes(data)
	s.listImportRoutes(data)
	s.tagRoutes(data)
	s.deckRoutes(data)
	s.priceRoutes(data)
	s.scanRoutes(data)
	s.authorityRoute(data)
	data.Handle("/", s.handle(func(http.ResponseWriter, *http.Request) error { return apperr.NotFound("notFound") }))

	mux := http.NewServeMux()
	mux.Handle("GET /api/version", s.handle(s.showVersion))
	mux.Handle("POST /api/connection", s.handle(s.connect))
	mux.Handle("/api/", s.requireAccessKey(data))
	return s.observe(keepOutOfCaches(s.refuseOtherSites(mux)))
}

// showVersion lets an update check without the key that the new program runs.
func (s *server) showVersion(w http.ResponseWriter, _ *http.Request) error {
	return send(w, http.StatusOK, map[string]string{"version": s.Version})
}

// keepOutOfCaches is for computers that several people use: the answers are personal and stay in no browser.
func keepOutOfCaches(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}

type handler func(w http.ResponseWriter, r *http.Request) error

// handle answers errors in the format that the interface understands.
func (s *server) handle(next handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		err := next(w, r)
		if err == nil || r.Context().Err() != nil {
			return
		}
		known, ok := apperr.As(err)
		if !ok {
			s.Log.Error("request failed", "method", r.Method, "path", r.URL.Path, "error", err)
			known = &apperr.Error{Status: http.StatusInternalServerError, Message: s.unexpected()}
		}
		_ = send(w, known.Status, map[string]any{"error": known.Message})
	})
}

// refuseOtherSites also refuses other names for this computer at home, where no key protects the data.
func (s *server) refuseOtherSites(next http.Handler) http.Handler {
	protection := http.NewCrossOriginProtection()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		isOtherName := s.AccessKey == "" && !isThisComputer(r.Host)
		if isOtherName || protection.Check(r) != nil {
			_ = send(w, http.StatusForbidden, map[string]any{"error": apperr.NewMessage("foreignSite", nil)})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func isThisComputer(host string) bool {
	switch (&url.URL{Host: host}).Hostname() {
	case "localhost", "127.0.0.1", "::1":
		return true
	}
	return false
}
