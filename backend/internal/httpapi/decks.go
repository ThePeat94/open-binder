package httpapi

import (
	"net/http"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/decks"
)

const (
	maxDeckName  = 80
	maxDeckNote  = 2000
	maxLabel     = 40
	maxLabels    = 12
	maxDeckText  = 200_000
	maxCardCount = 9999
)

func (s *server) deckRoutes(mux *http.ServeMux) {
	mux.Handle("GET /api/decks", s.handle(s.listDecks))
	mux.Handle("POST /api/decks", s.handle(s.createDeck))
	mux.Handle("GET /api/decks/{id}", s.handle(s.getDeck))
	mux.Handle("PATCH /api/decks/{id}", s.handle(s.updateDeck))
	mux.Handle("DELETE /api/decks/{id}", s.handle(s.deleteDeck))
	mux.Handle("POST /api/decks/{id}/copy", s.handle(s.copyDeck))
	mux.Handle("POST /api/decks/{id}/cards", s.handle(s.changeDeckCards))
	mux.Handle("POST /api/decks/{id}/copies", s.handle(s.addCopiesToDeck))
	mux.Handle("POST /api/decks/{id}/import", s.handle(s.importIntoDeck))
}

type deckFields struct {
	Name        field[string]   `json:"name"`
	Format      field[*string]  `json:"format"`
	Built       field[bool]     `json:"built"`
	Note        field[string]   `json:"note"`
	Labels      field[[]string] `json:"labels"`
	Pinned      field[bool]     `json:"pinned"`
	Archived    field[bool]     `json:"archived"`
	CoverCardID field[*string]  `json:"coverCardId"`
}

func (f *deckFields) IsValid() bool {
	for index := range f.Labels.value {
		if !tidy(&f.Labels.value[index], 1, maxLabel) {
			return false
		}
	}
	return len(f.Labels.value) <= maxLabels &&
		(!f.Name.isSet || tidy(&f.Name.value, 1, maxDeckName)) &&
		tidy(&f.Note.value, 0, maxDeckNote) &&
		(f.Format.value == nil || slices.Contains(cards.Formats, *f.Format.value))
}

func (f *deckFields) patch() decks.Patch {
	return decks.Patch{
		Name: f.Name.pointer(), Format: emptyForNull(f.Format), Built: f.Built.pointer(), Note: f.Note.pointer(),
		Labels: f.Labels.pointer(), Pinned: f.Pinned.pointer(), Archived: f.Archived.pointer(),
		CoverCardID: emptyForNull(f.CoverCardID),
	}
}

func emptyForNull(text field[*string]) *string {
	if text.isSet && text.value == nil {
		return new("")
	}
	return text.value
}

func (s *server) listDecks(w http.ResponseWriter, r *http.Request) error {
	list, err := decks.List(r.Context(), s.DB)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, list)
}

type newDeck struct {
	deckFields
	Text field[string] `json:"text"`
}

func (d *newDeck) IsValid() bool {
	return d.deckFields.IsValid() && d.Name.isSet && tidy(&d.Text.value, 0, maxDeckText)
}

func (s *server) createDeck(w http.ResponseWriter, r *http.Request) error {
	var body newDeck
	if err := read(r, maxBody, &body); err != nil {
		return err
	}
	created, err := decks.Create(r.Context(), s.DB, body.patch(), body.Text.value)
	if err != nil {
		return err
	}
	return send(w, http.StatusCreated, created)
}

func (s *server) getDeck(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	deck, err := decks.Get(r.Context(), s.DB, id)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, deck)
}

func (s *server) updateDeck(w http.ResponseWriter, r *http.Request) error {
	var body deckFields
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	deck, err := decks.Update(r.Context(), s.DB, id, body.patch())
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, deck)
}

func readWithID(r *http.Request, limit int64, body input) (int, error) {
	id, err := pathID(r)
	if err != nil {
		return 0, err
	}
	return id, read(r, limit, body)
}

func (s *server) deleteDeck(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := decks.Delete(r.Context(), s.DB, id); err != nil {
		return err
	}
	return sendNothing(w)
}

type deckCopy struct {
	Name string `json:"name"`
}

func (c *deckCopy) IsValid() bool { return tidy(&c.Name, 1, maxDeckName) }

func (s *server) copyDeck(w http.ResponseWriter, r *http.Request) error {
	var body deckCopy
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	deck, err := decks.Copy(r.Context(), s.DB, id, body.Name)
	if err != nil {
		return err
	}
	return send(w, http.StatusCreated, deck)
}

type deckChanges struct {
	Changes []decks.Change `json:"changes"`
}

func (c *deckChanges) IsValid() bool {
	return len(c.Changes) > 0 && !slices.ContainsFunc(c.Changes, func(change decks.Change) bool {
		return change.CardID == "" || !slices.Contains(decks.Sections, change.Section) || change.Quantity == 0 ||
			max(change.Quantity, -change.Quantity) > maxCardCount
	})
}

func (s *server) changeDeckCards(w http.ResponseWriter, r *http.Request) error {
	var body deckChanges
	id, err := readWithID(r, maxListBody, &body)
	if err != nil {
		return err
	}
	deck, err := decks.ChangeCards(r.Context(), s.DB, id, body.Changes)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, deck)
}

type cardCopies struct {
	Copies []decks.Copies `json:"copies"`
}

func (c *cardCopies) IsValid() bool {
	return c.Copies != nil && !slices.ContainsFunc(c.Copies, func(copies decks.Copies) bool {
		return copies.CardID == "" || copies.Quantity < 1 || copies.Quantity > maxCardCount
	})
}

func (s *server) addCopiesToDeck(w http.ResponseWriter, r *http.Request) error {
	var body cardCopies
	id, err := readWithID(r, maxListBody, &body)
	if err != nil {
		return err
	}
	added, err := decks.AddCopies(r.Context(), s.DB, id, body.Copies)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, added)
}

type deckImport struct {
	Text    string      `json:"text"`
	Replace field[bool] `json:"replace"`
}

func (i *deckImport) IsValid() bool { return tidy(&i.Text, 1, maxDeckText) }

func (s *server) importIntoDeck(w http.ResponseWriter, r *http.Request) error {
	var body deckImport
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	result, err := decks.Import(r.Context(), s.DB, id, body.Text, body.Replace.value)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, result)
}
