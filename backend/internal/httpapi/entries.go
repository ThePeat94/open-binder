package httpapi

import (
	"math"
	"net/http"
	"slices"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/collections"
	"github.com/ThePeat94/open-binder/internal/store"
)

func (s *server) entryRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/entries", s.handle(s.searchEntries))
	mux.Handle("GET /api/entries/copies", s.handle(s.listCopies))
	mux.Handle("GET /api/entries/growth", s.handle(s.readGrowth))
	mux.Handle("POST /api/entries", s.handle(s.addEntry))
	mux.Handle("POST /api/entries/add", s.handle(s.addCopies))
	mux.Handle("POST /api/entries/remove", s.handle(s.removeCopies))
	mux.Handle("POST /api/entries/restore", s.handle(s.restoreCopies))
	mux.Handle("POST /api/entries/move", s.handle(s.moveCopies))
	mux.Handle("POST /api/entries/sorted", s.handle(s.markSorted))
	mux.Handle("PATCH /api/entries/{id}", s.handle(s.updateEntry))
}

func (s *server) searchEntries(w http.ResponseWriter, r *http.Request) error {
	query := newQuery(r)
	search := collections.EntrySearch{
		Collection: query.optionalNumber("collection"),
		Text:       query.text("q", maxSearch),
		Sort:       query.oneOf("sort", collections.EntrySorts, "added"),
		Desc:       query.flag("desc", true),
		Offset:     query.number("offset", 0, 0, math.MaxInt32),
		Limit:      query.number("limit", usualPage, 1, maxPage),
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
	collection, search := query.optionalNumber("collection"), query.text("q", maxSearch)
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
		isOneOf(i.Condition, collections.Conditions) && isBetween(i.Quantity, 1, collections.MaxQuantity)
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

func (s *server) addEntry(w http.ResponseWriter, r *http.Request) error {
	var body copyInput
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	copy := body.copy()
	if !body.CollectionID.isSet {
		usual, err := collections.UsualCollection(r.Context(), s.DB)
		if err != nil {
			return err
		}
		copy.CollectionID = usual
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
	AddedAt field[store.Time] `json:"addedAt"`
	ToSort  field[int]        `json:"toSort"`
}

func (i *datedCopyInput) IsValid() bool {
	return i.isPlaced() && i.AddedAt.isSet && isBetween(i.ToSort, 0, math.MaxInt32)
}

func (i *datedCopyInput) copy() collections.DatedCopy {
	return collections.DatedCopy{Copy: i.copyInput.copy(), AddedAt: i.AddedAt.value, ToSort: i.ToSort.value}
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
	AddedAt field[store.Time] `json:"addedAt"`
	ToSort  field[int]        `json:"toSort"`
}

func (i *moveInput) IsValid() bool {
	return i.isPlaced() && i.To.isSet && isBetween(i.ToSort, 0, math.MaxInt32)
}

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
		moves[index] = collections.Move{
			Copy: move.copy(), To: int(move.To.value), AddedAt: move.AddedAt.pointer(), ToSort: move.ToSort.value,
		}
	}
	moved, err := collections.MoveCopies(r.Context(), s.DB, moves)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, moved)
}

type sortedInput struct {
	copiesInput
	IsSorted field[bool] `json:"isSorted"`
}

func (i *sortedInput) IsValid() bool { return i.copiesInput.IsValid() && i.IsSorted.isSet }

func (s *server) markSorted(w http.ResponseWriter, r *http.Request) error {
	var body sortedInput
	if err := read(r, maxListBody, &body); err != nil {
		return err
	}
	if err := collections.MarkSorted(r.Context(), s.DB, body.copies(), body.IsSorted.value); err != nil {
		return err
	}
	return sendNothing(w)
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
		isOneOf(p.Condition, collections.Conditions) && isBetween(p.Quantity, 0, collections.MaxQuantity) &&
		isBetween(p.Copies, 1, collections.MaxQuantity)
}

// updateEntry answers null when nothing is left of the entry.
func (s *server) updateEntry(w http.ResponseWriter, r *http.Request) error {
	var body entryPatch
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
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
