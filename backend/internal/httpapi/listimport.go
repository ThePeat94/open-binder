package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"

	"github.com/ThePeat94/open-binder/internal/collections"
	"github.com/ThePeat94/open-binder/internal/store"
)

func (s *server) listImportRoutes(mux *http.ServeMux) {
	mux.Handle("POST /api/entries/import/preview", s.handle(s.previewList))
	mux.Handle("POST /api/entries/import", s.handle(s.importList))
	mux.Handle("POST /api/entries/import/undo", s.handle(s.undoImport))
	mux.Handle("GET /api/export", s.handle(s.exportCSV))
}

type listInput struct {
	Text field[string] `json:"text"`
	// To is null when every folder of the file becomes a collection.
	To field[*targetInput] `json:"to"`
	// Folders is null when the import chooses them itself.
	Folders     field[*[]field[string]] `json:"folders"`
	OnlyMissing field[bool]             `json:"onlyMissing"`
}

// targetInput is the ID of a collection, or a name when it may be a new one.
type targetInput collections.Target

func (t *targetInput) UnmarshalJSON(content []byte) error {
	var id int32
	if json.Unmarshal(content, &id) == nil {
		t.ID = int(id)
		return nil
	}
	if err := json.Unmarshal(content, &t.Name); err != nil {
		return err
	}
	if !tidy(&t.Name, 1, collections.MaxName) {
		return errors.New("the name is empty or too long")
	}
	return nil
}

func (i *listInput) IsValid() bool {
	return i.Text.isSet && i.To.isSet && i.Folders.isSet && i.OnlyMissing.isSet
}

func (i *listInput) input() collections.ListInput {
	input := collections.ListInput{
		Text: i.Text.value, To: (*collections.Target)(i.To.value), OnlyMissing: i.OnlyMissing.value,
	}
	if i.Folders.value != nil {
		input.Folders = valuesOf(*i.Folders.value)
	}
	return input
}

func (s *server) previewList(w http.ResponseWriter, r *http.Request) error {
	var body listInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	preview, err := collections.PreviewList(r.Context(), s.DB, body.input())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, preview)
}

func (s *server) importList(w http.ResponseWriter, r *http.Request) error {
	var body listInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	result, err := collections.ImportList(r.Context(), s.DB, body.input())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, result)
}

type redatedInput struct {
	datedCopyInput
	Before field[store.Time] `json:"before"`
}

func (i *redatedInput) IsValid() bool { return i.datedCopyInput.IsValid() && i.Before.isSet }

type listResult struct {
	datedCopiesInput
	Redated field[[]redatedInput] `json:"redated"`
	Created field[[]field[int32]] `json:"created"`
}

func (i *listResult) IsValid() bool {
	return i.datedCopiesInput.IsValid() && i.Redated.isSet && i.Created.isSet &&
		!slices.ContainsFunc(i.Redated.value, func(copy redatedInput) bool { return !copy.IsValid() })
}

func (s *server) undoImport(w http.ResponseWriter, r *http.Request) error {
	var body listResult
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	result := collections.ListResult{Copies: body.copies()}
	for _, copy := range body.Redated.value {
		result.Redated = append(result.Redated, collections.Redated{DatedCopy: copy.copy(), Before: copy.Before.value})
	}
	for _, id := range valuesOf(body.Created.value) {
		result.Created = append(result.Created, int(id))
	}
	if err := collections.UndoImport(r.Context(), s.DB, result); err != nil {
		return err
	}
	return sendNothing(w)
}

func (s *server) exportCSV(w http.ResponseWriter, r *http.Request) error {
	query := newQuery(r)
	collection := query.optionalNumber("collection")
	if err := query.err(); err != nil {
		return err
	}
	text, err := collections.ExportCSV(r.Context(), s.DB, collection)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="collection.csv"`)
	_, err = io.WriteString(w, text)
	return err
}
