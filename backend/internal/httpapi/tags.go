package httpapi

import (
	"net/http"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
)

const (
	maxTagName    = 40
	maxTags       = 30
	maxTagChanges = 100
)

func (s *server) tagRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/tags", s.handle(s.listTags))
	mux.Handle("PUT /api/tags/{oracleId}", s.handle(s.setCardTags))
	mux.Handle("PATCH /api/tags/{name}", s.handle(s.renameTag))
	mux.Handle("DELETE /api/tags/{name}", s.handle(s.deleteTag))
	mux.Handle("POST /api/tags/shared", s.handle(s.listSharedTags))
	mux.Handle("POST /api/tags/change", s.handle(s.changeTags))
}

func (s *server) listTags(w http.ResponseWriter, r *http.Request) error {
	tags, err := collections.ListTags(r.Context(), s.DB)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, tags)
}

type tagsInput struct {
	Tags field[[]field[string]] `json:"tags"`
}

func (i *tagsInput) IsValid() bool {
	for index := range i.Tags.value {
		if !tidy(&i.Tags.value[index].value, 1, maxTagName) {
			return false
		}
	}
	return i.Tags.isSet && len(i.Tags.value) <= maxTags
}

func (s *server) setCardTags(w http.ResponseWriter, r *http.Request) error {
	var body tagsInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	tags, err := collections.SetCardTags(r.Context(), s.DB, r.PathValue("oracleId"), valuesOf(body.Tags.value))
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, tags)
}

type tagInput struct {
	Name string `json:"name"`
}

func (i *tagInput) IsValid() bool { return tidy(&i.Name, 1, maxTagName) }

func (s *server) renameTag(w http.ResponseWriter, r *http.Request) error {
	var body tagInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	if err := collections.RenameTag(r.Context(), s.DB, r.PathValue("name"), body.Name); err != nil {
		return err
	}
	return sendNothing(w)
}

func (s *server) deleteTag(w http.ResponseWriter, r *http.Request) error {
	if err := collections.DeleteTag(r.Context(), s.DB, r.PathValue("name")); err != nil {
		return err
	}
	return sendNothing(w)
}

type cardsInput struct {
	CardIDs field[[]field[string]] `json:"cardIds"`
}

func (i *cardsInput) IsValid() bool { return i.CardIDs.isSet }

func (s *server) listSharedTags(w http.ResponseWriter, r *http.Request) error {
	var body cardsInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	tags, err := collections.SharedTags(r.Context(), s.DB, valuesOf(body.CardIDs.value))
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, tags)
}

type tagChange struct {
	cardsInput
	Tag   string      `json:"tag"`
	IsSet field[bool] `json:"isSet"`
}

func (c *tagChange) IsValid() bool {
	return c.cardsInput.IsValid() && c.IsSet.isSet && tidy(&c.Tag, 1, maxTagName)
}

type tagChanges struct {
	Changes field[[]*tagChange] `json:"changes"`
}

func (c *tagChanges) IsValid() bool {
	isWrong := func(change *tagChange) bool { return change == nil || !change.IsValid() }
	return c.Changes.isSet && len(c.Changes.value) <= maxTagChanges && !slices.ContainsFunc(c.Changes.value, isWrong)
}

func (s *server) changeTags(w http.ResponseWriter, r *http.Request) error {
	var body tagChanges
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	changes := make([]collections.TagChange, len(body.Changes.value))
	for index, change := range body.Changes.value {
		changes[index] = collections.TagChange{
			Tag: change.Tag, IsSet: change.IsSet.value, CardIDs: valuesOf(change.CardIDs.value),
		}
	}
	changed, err := collections.ChangeTags(r.Context(), s.DB, changes)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, changed)
}
