package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
)

const (
	maxNote     = 2000
	maxQuantity = 9999
)

func (s *server) collectionRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/collections", s.handle(s.listCollections))
	mux.Handle("POST /api/collections", s.handle(s.createCollection))
	mux.Handle("PATCH /api/collections/{id}", s.handle(s.updateCollection))
	mux.Handle("DELETE /api/collections/{id}", s.handle(s.deleteCollection))
	mux.Handle("POST /api/collections/restore", s.handle(s.restoreCollection))
	mux.Handle("POST /api/collections/{id}/move", s.handle(s.moveCollection))

	mux.Handle("POST /api/entries/import/preview", s.handle(s.previewList))
	mux.Handle("POST /api/entries/import", s.handle(s.importList))
	mux.Handle("POST /api/entries/import/undo", s.handle(s.undoImport))
	mux.Handle("GET /api/export", s.handle(s.exportCSV))

	mux.Handle("GET /api/entries", s.handle(s.searchEntries))
	mux.Handle("GET /api/entries/copies", s.handle(s.listCopies))
	mux.Handle("GET /api/entries/growth", s.handle(s.readGrowth))
	mux.Handle("POST /api/entries", s.handle(s.addEntry))
	mux.Handle("POST /api/entries/add", s.handle(s.addCopies))
	mux.Handle("POST /api/entries/remove", s.handle(s.removeCopies))
	mux.Handle("POST /api/entries/restore", s.handle(s.restoreCopies))
	mux.Handle("POST /api/entries/move", s.handle(s.moveCopies))
	mux.Handle("PATCH /api/entries/{id}", s.handle(s.updateEntry))
	mux.Handle("DELETE /api/entries/{id}", s.handle(s.deleteEntry))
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
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var body collectionPatch
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	patch := collections.Patch{
		Name: body.Name.pointer(), Color: body.Color.pointer(), Note: body.Note.pointer(), Pinned: body.Pinned.pointer(),
		CoverCardID: body.CoverCardID.pointer(),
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
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var body moveAllInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	moves, err := collections.MoveAll(r.Context(), s.DB, id, int(body.To.value))
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, moves)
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
	Before field[collections.Time] `json:"before"`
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

func (s *server) searchEntries(w http.ResponseWriter, r *http.Request) error {
	query := newQuery(r)
	search := collections.EntrySearch{
		Collection: query.optionalNumber("collection"),
		Text:       query.text("q", 500),
		Sort:       query.oneOf("sort", collections.EntrySorts, "added"),
		Desc:       query.flag("desc", true),
		Offset:     query.number("offset", 0, 0, math.MaxInt32),
		Limit:      query.number("limit", 60, 1, 200),
	}
	if err := query.err(); err != nil {
		return err
	}
	page, err := collections.SearchEntries(r.Context(), s.DB, search)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, page)
}

func (s *server) listCopies(w http.ResponseWriter, r *http.Request) error {
	query := newQuery(r)
	collection, search := query.optionalNumber("collection"), query.text("q", 500)
	if err := query.err(); err != nil {
		return err
	}
	copies, err := collections.ListCopies(r.Context(), s.DB, collection, search)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, copies)
}

func (s *server) readGrowth(w http.ResponseWriter, r *http.Request) error {
	query := newQuery(r)
	collection := query.optionalNumber("collection")
	if err := query.err(); err != nil {
		return err
	}
	growth, err := collections.ReadGrowth(r.Context(), s.DB, collection)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, growth)
}

// copyInput leaves out what is usual.
type copyInput struct {
	CollectionID field[int32]  `json:"collectionId"`
	CardID       field[string] `json:"cardId"`
	Finish       field[string] `json:"finish"`
	Language     field[string] `json:"language"`
	Condition    field[string] `json:"condition"`
	Quantity     field[int]    `json:"quantity"`
}

func (i *copyInput) IsValid() bool {
	return i.CardID.isSet && isOneOf(i.Finish, cards.Finishes) && isOneOf(i.Language, cards.Languages) &&
		isOneOf(i.Condition, collections.Conditions) && isBetween(i.Quantity, 1, maxQuantity)
}

func (i *copyInput) isPlaced() bool { return i.CollectionID.isSet && i.IsValid() }

func (i *copyInput) copy() collections.Copy {
	plain := collections.PlainCopy(i.CardID.value)
	return collections.Copy{
		CollectionID: int(i.CollectionID.value), CardID: i.CardID.value, Finish: i.Finish.or(plain.Finish),
		Language: i.Language.or(plain.Language), Condition: i.Condition.or(plain.Condition),
		Quantity: i.Quantity.or(plain.Quantity),
	}
}

// addEntry puts a card without a collection into the first one.
func (s *server) addEntry(w http.ResponseWriter, r *http.Request) error {
	var body copyInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	copy := body.copy()
	if !body.CollectionID.isSet {
		first, err := collections.First(r.Context(), s.DB)
		if err != nil {
			return err
		}
		copy.CollectionID = first
	}
	entry, err := collections.AddEntry(r.Context(), s.DB, copy)
	if err != nil {
		return err
	}
	return send(w, http.StatusCreated, entry)
}

type copiesInput struct {
	Copies field[[]copyInput] `json:"copies"`
}

func (i *copiesInput) IsValid() bool {
	return i.Copies.isSet && !slices.ContainsFunc(i.Copies.value, func(copy copyInput) bool { return !copy.isPlaced() })
}

func (i *copiesInput) copies() []collections.Copy {
	copies := make([]collections.Copy, len(i.Copies.value))
	for index, copy := range i.Copies.value {
		copies[index] = copy.copy()
	}
	return copies
}

func (s *server) addCopies(w http.ResponseWriter, r *http.Request) error {
	var body copiesInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	if err := collections.AddCopies(r.Context(), s.DB, body.copies()); err != nil {
		return err
	}
	return sendNothing(w)
}

func (s *server) removeCopies(w http.ResponseWriter, r *http.Request) error {
	var body copiesInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	removed, err := collections.RemoveCopies(r.Context(), s.DB, body.copies())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, removed)
}

type datedCopyInput struct {
	copyInput
	AddedAt field[collections.Time] `json:"addedAt"`
}

func (i *datedCopyInput) IsValid() bool { return i.isPlaced() && i.AddedAt.isSet }

func (i *datedCopyInput) copy() collections.DatedCopy {
	return collections.DatedCopy{Copy: i.copyInput.copy(), AddedAt: i.AddedAt.value}
}

type datedCopiesInput struct {
	Copies field[[]datedCopyInput] `json:"copies"`
}

func (i *datedCopiesInput) IsValid() bool {
	isWrong := func(copy datedCopyInput) bool { return !copy.IsValid() }
	return i.Copies.isSet && !slices.ContainsFunc(i.Copies.value, isWrong)
}

func (i *datedCopiesInput) copies() []collections.DatedCopy {
	copies := make([]collections.DatedCopy, len(i.Copies.value))
	for index, copy := range i.Copies.value {
		copies[index] = copy.copy()
	}
	return copies
}

func (s *server) restoreCopies(w http.ResponseWriter, r *http.Request) error {
	var body datedCopiesInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	if err := collections.RestoreCopies(r.Context(), s.DB, body.copies()); err != nil {
		return err
	}
	return sendNothing(w)
}

type moveInput struct {
	copyInput
	moveAllInput
	AddedAt field[collections.Time] `json:"addedAt"`
}

func (i *moveInput) IsValid() bool { return i.isPlaced() && i.To.isSet }

type movesInput struct {
	Moves field[[]moveInput] `json:"moves"`
}

func (i *movesInput) IsValid() bool {
	return i.Moves.isSet && !slices.ContainsFunc(i.Moves.value, func(move moveInput) bool { return !move.IsValid() })
}

func (s *server) moveCopies(w http.ResponseWriter, r *http.Request) error {
	var body movesInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	moves := make([]collections.Move, len(body.Moves.value))
	for index, move := range body.Moves.value {
		moves[index] = collections.Move{Copy: move.copy(), To: int(move.To.value), AddedAt: move.AddedAt.pointer()}
	}
	moved, err := collections.MoveCopies(r.Context(), s.DB, moves)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, moved)
}

type entryPatch struct {
	CollectionID field[int32]  `json:"collectionId"`
	Finish       field[string] `json:"finish"`
	Language     field[string] `json:"language"`
	Condition    field[string] `json:"condition"`
	// Quantity 0 removes the entry.
	Quantity field[int] `json:"quantity"`
	// Copies says how many of them change. Without it all of them do.
	Copies field[int] `json:"copies"`
}

func (p *entryPatch) IsValid() bool {
	return isOneOf(p.Finish, cards.Finishes) && isOneOf(p.Language, cards.Languages) &&
		isOneOf(p.Condition, collections.Conditions) && isBetween(p.Quantity, 0, maxQuantity) &&
		isBetween(p.Copies, 1, maxQuantity)
}

// updateEntry answers null when nothing is left of the entry.
func (s *server) updateEntry(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var body entryPatch
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	patch := collections.EntryPatch{
		Finish: body.Finish.pointer(), Language: body.Language.pointer(), Condition: body.Condition.pointer(),
		Quantity: body.Quantity.pointer(), Copies: body.Copies.pointer(),
	}
	if body.CollectionID.isSet {
		patch.CollectionID = new(int(body.CollectionID.value))
	}
	entry, err := collections.UpdateEntry(r.Context(), s.DB, id, patch)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, entry)
}

func (s *server) deleteEntry(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := collections.DeleteEntry(r.Context(), s.DB, id); err != nil {
		return err
	}
	return sendNothing(w)
}
