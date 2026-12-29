package decks

import (
	"context"
	"strings"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/decktext"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

// maxSuggestions is enough for typing mistakes. Each one takes a moment, because it compares the names of all cards.
const maxSuggestions = 50

type ImportResult struct {
	Added    int             `json:"added"`
	Problems []ImportProblem `json:"problems"`
	// Changes are what the import did to the deck, so it can be undone.
	Changes []Change `json:"changes"`
}

type ImportProblem struct {
	Line    int            `json:"line"`
	Text    string         `json:"text"`
	Message apperr.Message `json:"message"`
	// Added is false when the line is missing in the deck. Otherwise only the printing differs or the name was unknown.
	Added bool `json:"added"`
	// Suggestion adds the card with the most similar name.
	Suggestion *Suggestion `json:"suggestion"`
}

type Suggestion struct {
	Change
	Name string `json:"name"`
}

type Created struct {
	Deck
	ImportResult
}

// Create starts a deck with the cards of a deck list, which may be empty.
func Create(ctx context.Context, db store.DB, fields Patch, text string) (Created, error) {
	lines := decktext.Parse(text)
	var created Created
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		if err := cards.AssertCoverExists(ctx, tx, fields.CoverCardID); err != nil {
			return err
		}
		var err error
		created.Deck, err = one(query(ctx, tx, `
			INSERT INTO decks (name, format, built, note, labels, pinned, archived, cover_card_id)
			VALUES (
			  $1, nullif($2, ''), coalesce($3, false), coalesce($4, ''), coalesce($5::text[], '{}'),
			  coalesce($6, false), coalesce($7, false), nullif($8, '')
			) RETURNING `+columns,
			fields.Name, fields.Format, fields.Built, fields.Note, fields.Labels, fields.Pinned, fields.Archived,
			fields.CoverCardID))
		if err != nil {
			return err
		}
		created.ImportResult, err = applyLines(ctx, tx, created.Deck, lines, nil)
		if err == nil && strings.TrimSpace(text) != "" {
			return created.assertFoundCards()
		}
		return err
	})
	return created, err
}

// Import adds the cards of a deck list, or replaces the whole deck with them.
func Import(ctx context.Context, db store.DB, id int, text string, isReplacing bool) (ImportResult, error) {
	lines := decktext.Parse(text)
	var result ImportResult
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		deck, err := Find(ctx, tx, id)
		if err != nil {
			return err
		}
		if !isReplacing {
			result, err = applyLines(ctx, tx, deck, lines, nil)
			return err
		}
		rows, err := tx.Query(ctx,
			"SELECT card_id, section, -quantity FROM deck_cards WHERE deck_id = $1 ORDER BY section, card_id", id)
		if err != nil {
			return err
		}
		removals, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Change])
		if err != nil {
			return err
		}
		if result, err = applyLines(ctx, tx, deck, lines, removals); err != nil {
			return err
		}
		return result.assertFoundCards()
	})
	return result, err
}

// assertFoundCards ends the change, so a wrong paste neither creates an empty deck nor clears a full one.
func (r ImportResult) assertFoundCards() error {
	if r.Added == 0 {
		return apperr.BadRequest("noKnownCardInText", nil)
	}
	return nil
}

func applyLines(
	ctx context.Context, tx pgx.Tx, deck Deck, lines []decktext.Line, removals []Change,
) (ImportResult, error) {
	finder := cards.NewFinder(tx, &cards.ForDeck{ID: deck.ID, Format: string(deck.Format)})
	wanted := make([]cards.Wanted, len(lines))
	for index, line := range lines {
		wanted[index] = cards.Wanted{
			Name: line.Name, FullName: line.FullName, Set: line.SetCode, Number: line.CollectorNumber,
		}
	}
	found, err := finder.FindAll(ctx, wanted)
	if err != nil {
		return ImportResult{}, err
	}

	result := ImportResult{Problems: []ImportProblem{}, Changes: append([]Change{}, removals...)}
	unknown := 0
	for index, line := range lines {
		problem := ImportProblem{Line: line.Number, Text: line.Text}
		switch card := found[index]; {
		case line.Quantity == 0:
			problem.Message = apperr.NewMessage("quantityIsZero", nil)
		case card == nil:
			problem.Message = apperr.NewMessage("unknownCard", nil)
			// Without a suggestion, the import ends soon when the person has left.
			if unknown++; unknown <= maxSuggestions && ctx.Err() == nil {
				if problem.Suggestion, err = suggest(ctx, finder, line); err != nil {
					return ImportResult{}, err
				}
			}
		default:
			result.Changes = append(result.Changes, Change{card.ID, line.Section, line.Quantity})
			result.Added += line.Quantity
			if card.Differs == cards.SameCard {
				continue
			}
			problem.Added = true
			problem.Message = card.DescribeDifference(strings.ToUpper(line.SetCode), line.CollectorNumber)
		}
		result.Problems = append(result.Problems, problem)
	}
	return result, applyChanges(ctx, tx, deck.ID, result.Changes)
}

func suggest(ctx context.Context, finder *cards.Finder, line decktext.Line) (*Suggestion, error) {
	similar, err := finder.Suggest(ctx, line.Name)
	if err != nil || similar == nil {
		return nil, err
	}
	return &Suggestion{Change{similar.ID, line.Section, line.Quantity}, similar.Name}, nil
}
