package httpapi

import (
	"net/http"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/collections"
)

const maxNote = 2000

func (s *server) collectionRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/collections", s.handle(s.listCollections))
	mux.Handle("POST /api/collections", s.handle(s.createCollection))
	mux.Handle("PATCH /api/collections/{id}", s.handle(s.updateCollection))
	mux.Handle("DELETE /api/collections/{id}", s.handle(s.deleteCollection))
	mux.Handle("POST /api/collections/restore", s.handle(s.restoreCollection))
	mux.Handle("POST /api/collections/{id}/move", s.handle(s.moveCollection))
}

func (s *server) listCollections(w http.ResponseWriter, r *http.Request) error {
	list, err := collections.List(r.Context(), s.DB)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, list)
}

type collectionInput struct {
	Name  field[string] `json:"name"`
	Color field[string] `json:"color"`
}

func (i *collectionInput) IsValid() bool { return i.Name.isSet && i.isValidPatch() }

func (i *collectionInput) isValidPatch() bool {
	return (!i.Name.isSet || tidy(&i.Name.value, 1, collections.MaxName)) && isOneOf(i.Color, collections.Colors)
}

func (s *server) createCollection(w http.ResponseWriter, r *http.Request) error {
	var body collectionInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	created, err := collections.Create(r.Context(), s.DB, body.Name.value, body.Color.value)
	if err != nil {
		return err
	}
	return send(w, http.StatusCreated, created)
}

type collectionPatch struct {
	collectionInput
	Note        field[string]  `json:"note"`
	Pinned      field[bool]    `json:"pinned"`
	CoverCardID field[*string] `json:"coverCardId"`
}

func (p *collectionPatch) IsValid() bool { return p.isValidPatch() && tidy(&p.Note.value, 0, maxNote) }

func (p *collectionPatch) isComplete() bool {
	return p.Name.isSet && p.Color.isSet && p.Note.isSet && p.Pinned.isSet && p.CoverCardID.isSet
}

func (s *server) updateCollection(w http.ResponseWriter, r *http.Request) error {
	var body collectionPatch
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	patch := collections.Patch{
		Name: body.Name.pointer(), Color: body.Color.pointer(), Note: body.Note.pointer(), Pinned: body.Pinned.pointer(),
		CoverCardID: emptyForNull(body.CoverCardID),
	}
	if sent := body.CoverCardID.value; sent != nil && *sent == "" {
		// Only null takes the cover away here. An empty ID is an unknown card.
		patch.CoverCardID = new("unknown")
	}
	if err := collections.Update(r.Context(), s.DB, id, patch); err != nil {
		return err
	}
	return sendNothing(w)
}

func (s *server) deleteCollection(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	query := newQuery(r)
	keepCards := query.flag("keepCards", false)
	if !query.values.Has("keepCards") {
		return apperr.InvalidInput()
	}
	if err := query.err(); err != nil {
		return err
	}
	copies, err := collections.Delete(r.Context(), s.DB, id, keepCards)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, copies)
}

type deletedInput struct {
	Collection struct {
		collectionPatch
		ID field[int32] `json:"id"`
	} `json:"collection"`
	datedCopiesInput
	KeepCards field[bool] `json:"keepCards"`
}

func (i *deletedInput) IsValid() bool {
	collection := &i.Collection
	return collection.isComplete() && collection.IsValid() && collection.ID.value > 0 && i.datedCopiesInput.IsValid() &&
		i.KeepCards.isSet
}

func (s *server) restoreCollection(w http.ResponseWriter, r *http.Request) error {
	var body deletedInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	collection := body.Collection
	err := collections.Restore(r.Context(), s.DB, collections.Deleted{
		ID: int(collection.ID.value), Name: collection.Name.value, Color: collection.Color.value,
		Note: collection.Note.value, Pinned: collection.Pinned.value, CoverCardID: collection.CoverCardID.value,
		Copies: body.copies(), KeepCards: body.KeepCards.value,
	})
	if err != nil {
		return err
	}
	return sendNothing(w)
}

type moveAllInput struct {
	To field[int32] `json:"to"`
}

func (i *moveAllInput) IsValid() bool { return i.To.isSet }

func (s *server) moveCollection(w http.ResponseWriter, r *http.Request) error {
	var body moveAllInput
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	moves, err := collections.MoveAll(r.Context(), s.DB, id, int(body.To.value))
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, moves)
}
