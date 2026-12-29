// Package httpapi answers the requests of the interface.
package httpapi

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Job is work in the background that a person can start and watch.
type Job interface {
	Status(ctx context.Context) (any, error)
	// Start does nothing while the job is running. Afterwards the status says that it runs.
	Start()
}

type LocalNames interface {
	// Find answers nil when the card has no name in this language.
	Find(ctx context.Context, cardID, language string) (*string, error)
}

type Scanner interface {
	Match(ctx context.Context, hashes []string) (any, error)
}

type Dependencies struct {
	Log        *slog.Logger
	DB         *pgxpool.Pool
	Importer   Job
	Backfill   Job
	Artworks   Job
	LocalNames LocalNames
	Scanner    Scanner
	WebRoot    string
	// AccessKey is empty when only this computer can reach the app.
	AccessKey string
	// IsHosted means that the app runs on a server on the internet instead of the user's own computer.
	IsHosted bool
	// Authority is the certificate that phones have to trust in the network at home, in DER format.
	Authority []byte
}

type server struct {
	Dependencies
	keys guard
}

func New(dependencies Dependencies) http.Handler {
	s := &server{Dependencies: dependencies}
	mux := http.NewServeMux()
	s.cardRoutes(mux)
	s.collectionRoutes(mux)
	s.tagRoutes(mux)
	s.deckRoutes(mux)
	s.priceRoutes(mux)
	s.scanRoutes(mux)
	s.authorityRoute(mux)
	mux.Handle("POST /api/connection", s.handle(s.connect))
	mux.Handle("/api/", s.handle(func(http.ResponseWriter, *http.Request) error { return apperr.NotFound("notFound") }))
	mux.Handle("/", s.handle(s.serveInterface))
	return s.requireAccessKey(s.refuseOtherSites(mux))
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
			known = apperr.New(http.StatusInternalServerError, "unexpected", apperr.Params{"isHosted": s.IsHosted})
		}
		_ = send(w, known.Status, map[string]any{"error": known.Message})
	})
}

func (s *server) refuseOtherSites(next http.Handler) http.Handler {
	protection := http.NewCrossOriginProtection()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if protection.Check(r) != nil {
			_ = send(w, http.StatusForbidden, map[string]any{"error": apperr.NewMessage("foreignSite", nil)})
			return
		}
		next.ServeHTTP(w, r)
	})
}
