package httpapi

import (
	"math"
	"net/http"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
	"github.com/ThePeat94/mtg-deck-tracker/internal/decks"
)

const (
	maxSearch = 500
	maxPage   = 200
	usualPage = 60
)

func (s *server) cardRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/cards", s.handle(s.searchCards))
	mux.Handle("GET /api/cards/{id}", s.handle(s.getCard))
	mux.Handle("GET /api/cards/{id}/names/{language}", s.handle(s.getLocalName))
	mux.Handle("GET /api/sets", s.handle(s.listSets))
	mux.Handle("GET /api/import", s.handle(s.getImport))
	mux.Handle("POST /api/import", s.handle(s.startImport))
}

func (s *server) searchCards(w http.ResponseWriter, r *http.Request) error {
	q := newQuery(r)
	search := cards.Search{
		Query:        q.text("q", maxSearch),
		Sort:         q.oneOf("sort", cards.Sorts, "name"),
		IsDescending: q.flag("desc", false),
		IsForPrints:  q.flag("prints", false),
		Deck:         q.number("deck", 0, math.MinInt32, math.MaxInt32),
		Offset:       q.number("offset", 0, 0, math.MaxInt32),
		Limit:        q.number("limit", usualPage, 1, maxPage),
	}
	if err := q.err(); err != nil {
		return err
	}
	page, err := cards.SearchCards(r.Context(), s.DB, search)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, page)
}

type cardPage struct {
	*cards.Detail
	Tags    []string            `json:"tags"`
	Entries []collections.Entry `json:"entries"`
	Decks   []decks.CardDeck    `json:"decks"`
}

func (s *server) getCard(w http.ResponseWriter, r *http.Request) error {
	ctx := r.Context()
	card, err := cards.GetCard(ctx, s.DB, r.PathValue("id"))
	if err != nil {
		return err
	}
	if card == nil {
		return apperr.NotFound("unknownCard")
	}
	page := cardPage{Detail: card}
	if page.Tags, err = collections.CardTags(ctx, s.DB, card.OracleID); err != nil {
		return err
	}
	if page.Entries, err = collections.CardEntries(ctx, s.DB, card.OracleID); err != nil {
		return err
	}
	if page.Decks, err = decks.CardDecks(ctx, s.DB, card.OracleID); err != nil {
		return err
	}
	return send(w, http.StatusOK, page)
}

func (s *server) getLocalName(w http.ResponseWriter, r *http.Request) error {
	language := r.PathValue("language")
	if !slices.Contains(cards.Languages, language) {
		return apperr.InvalidInput()
	}
	name, err := s.LocalNames.Find(r.Context(), r.PathValue("id"), language)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, map[string]any{"name": name})
}

func (s *server) listSets(w http.ResponseWriter, r *http.Request) error {
	sets, err := cards.ListSets(r.Context(), s.DB)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, sets)
}

func (s *server) getImport(w http.ResponseWriter, r *http.Request) error {
	status, err := s.Importer.Status(r.Context())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, status)
}

func (s *server) startImport(w http.ResponseWriter, r *http.Request) error {
	s.Importer.Start()
	status, err := s.Importer.Status(r.Context())
	if err != nil {
		return err
	}
	return send(w, http.StatusAccepted, status)
}
