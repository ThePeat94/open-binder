package httpapi

import (
	"net/http"
	"regexp"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/scan"
)

const maxHashes = 64

var hashPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)

func (s *server) scanRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/scan/artworks", s.handle(s.artworkStatus))
	mux.Handle("POST /api/scan/artworks", s.handle(s.loadArtworks))
	mux.Handle("POST /api/scan", s.handle(s.matchPhoto))
}

func (s *server) artworkStatus(w http.ResponseWriter, r *http.Request) error {
	status, err := s.Artworks.Status(r.Context())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, status)
}

func (s *server) loadArtworks(w http.ResponseWriter, r *http.Request) error {
	status, err := s.Artworks.Status(r.Context())
	if err != nil {
		return err
	}
	if status, ok := status.(scan.Status); ok && status.NeedsCardData {
		return apperr.Conflict("updateCardsFirst", nil)
	}
	s.Artworks.Start()
	if status, err = s.Artworks.Status(r.Context()); err != nil {
		return err
	}
	return send(w, http.StatusAccepted, status)
}

type scanInput struct {
	Hashes []string `json:"hashes"`
}

func (input *scanInput) IsValid() bool {
	isInvalid := func(hash string) bool { return !hashPattern.MatchString(hash) }
	return len(input.Hashes) > 0 && len(input.Hashes) <= maxHashes && !slices.ContainsFunc(input.Hashes, isInvalid)
}

func (s *server) matchPhoto(w http.ResponseWriter, r *http.Request) error {
	var input scanInput
	if err := read(r, maxBody, &input); err != nil {
		return err
	}
	result, err := s.Scanner.Match(r.Context(), input.Hashes)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, result)
}
