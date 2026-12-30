package httpapi

import (
	"net/http"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/collections"
	"github.com/jackc/pgx/v5/pgtype"
)

func (s *server) pileRoutes(mux *http.ServeMux) {
	mux.Handle("PUT /api/piles/{id}", s.handle(s.addPile))
	mux.Handle("DELETE /api/piles/{id}", s.handle(s.undoPile))
}

func pileID(r *http.Request) (pgtype.UUID, error) {
	var id pgtype.UUID
	if id.Scan(r.PathValue("id")) != nil {
		return id, apperr.InvalidInput()
	}
	return id, nil
}

func (s *server) addPile(w http.ResponseWriter, r *http.Request) error {
	id, err := pileID(r)
	if err != nil {
		return err
	}
	var body copiesInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	if err := collections.AddPile(r.Context(), s.DB, id, body.copies()); err != nil {
		return err
	}
	return sendNothing(w)
}

func (s *server) undoPile(w http.ResponseWriter, r *http.Request) error {
	id, err := pileID(r)
	if err != nil {
		return err
	}
	if err := collections.UndoPile(r.Context(), s.DB, id); err != nil {
		return err
	}
	return sendNothing(w)
}
