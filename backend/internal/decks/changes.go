package decks

import (
	"context"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

// Patch changes only the fields that are set. An empty format or cover card means that the deck has none.
type Patch struct {
	Name        *string
	Format      *string
	Built       *bool
	Note        *string
	Labels      *[]string
	Pinned      *bool
	Archived    *bool
	CoverCardID *string
}

// Change adds copies, or removes them when Quantity is negative. Moving a card or choosing another printing is one
// removal and one addition. The negated changes undo it.
type Change struct {
	CardID   string  `json:"cardId"`
	Section  Section `json:"section"`
	Quantity int     `json:"quantity"`
}

type Copies struct {
	CardID   string `json:"cardId"`
	Quantity int    `json:"quantity"`
}

// AddedCopies is what copying cards from a collection did to the deck.
type AddedCopies struct {
	Added int `json:"added"`
	// LeftOut are copies that the format does not allow in addition to those in the deck.
	LeftOut int `json:"leftOut"`
	// Changes are there for undoing it.
	Changes []Change `json:"changes"`
}

func Update(ctx context.Context, db store.DB, id int, patch Patch) (Deck, error) {
	var deck Deck
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		if _, err := Find(ctx, tx, id); err != nil {
			return err
		}
		if err := patch.assertCoverExists(ctx, tx); err != nil {
			return err
		}
		// A deck that is only pinned or archived keeps its place in the list.
		isOnlyPutAway := patch.Name == nil && patch.Format == nil && patch.Built == nil && patch.Note == nil &&
			patch.Labels == nil && patch.CoverCardID == nil
		var err error
		deck, err = one(query(ctx, tx, `
			UPDATE decks SET
			  name = coalesce(@name, name), format = nullif(coalesce(@format, format), ''),
			  built = coalesce(@built, built), note = coalesce(@note, note), labels = coalesce(@labels, labels),
			  pinned = coalesce(@pinned, pinned), archived = coalesce(@archived, archived),
			  cover_card_id = nullif(coalesce(@cover, cover_card_id), ''),
			  updated_at = CASE
			    WHEN @is_only_put_away THEN updated_at ELSE date_trunc('milliseconds', clock_timestamp())
			  END
			WHERE id = @id RETURNING `+columns,
			pgx.NamedArgs{
				"id": id, "name": patch.Name, "format": patch.Format, "built": patch.Built, "note": patch.Note,
				"labels": patch.Labels, "pinned": patch.Pinned, "archived": patch.Archived, "cover": patch.CoverCardID,
				"is_only_put_away": isOnlyPutAway,
			}))
		return err
	})
	return deck, err
}

func (p Patch) assertCoverExists(ctx context.Context, db store.DB) error {
	if p.CoverCardID == nil || *p.CoverCardID == "" {
		return nil
	}
	return cards.AssertExists(ctx, db, *p.CoverCardID)
}

func Copy(ctx context.Context, db store.DB, id int, name string) (Deck, error) {
	var deck Deck
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		var err error
		deck, err = one(query(ctx, tx, `
			INSERT INTO decks (name, format, note, labels, cover_card_id)
			SELECT $2, format, note, labels, cover_card_id FROM decks WHERE id = $1 RETURNING `+columns, id, name))
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO deck_cards (deck_id, section, card_id, quantity)
			SELECT $2, section, card_id, quantity FROM deck_cards WHERE deck_id = $1`, id, deck.ID)
		return err
	})
	return deck, err
}

func Delete(ctx context.Context, db store.DB, id int) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		deleted, err := tx.Exec(ctx, "DELETE FROM decks WHERE id = $1", id)
		if err == nil && deleted.RowsAffected() == 0 {
			return errGone()
		}
		return err
	})
}

// ChangeCards applies all changes or none.
func ChangeCards(ctx context.Context, db store.DB, id int, changes []Change) (Detail, error) {
	if err := store.Change(ctx, db, func(tx pgx.Tx) error {
		if _, err := Find(ctx, tx, id); err != nil {
			return err
		}
		return applyChanges(ctx, tx, id, changes)
	}); err != nil {
		return Detail{}, err
	}
	return Get(ctx, db, id)
}

// AddCopies adds to the main deck what the format still allows. All printings of a card count together, as in the rule
// checks.
func AddCopies(ctx context.Context, db store.DB, id int, copies []Copies) (AddedCopies, error) {
	result := AddedCopies{Changes: []Change{}}
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		deck, err := Find(ctx, tx, id)
		if err != nil {
			return err
		}
		rows, err := tx.Query(ctx, `
			SELECT card_id, quantity FROM deck_cards WHERE deck_id = $1 AND section <> 'maybe'
			ORDER BY section, card_id`, id)
		if err != nil {
			return err
		}
		inDeck, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Copies])
		if err != nil {
			return err
		}
		format := string(deck.Format)
		present, err := readCopies(ctx, tx, format, inDeck)
		if err != nil {
			return err
		}
		added, err := readCopies(ctx, tx, format, copies)
		if err != nil {
			return err
		}
		byCard := map[string][]Card{}
		for _, printings := range groupByCard(present) {
			byCard[printings[0].Card.OracleID] = printings
		}
		for _, printings := range groupByCard(added) {
			others := byCard[printings[0].Card.OracleID]
			free := CopyLimit(format, slices.Concat(others, printings)) - count(others)
			for _, printing := range printings {
				quantity := max(0, min(printing.Quantity, free))
				free -= quantity
				result.Added += quantity
				result.LeftOut += printing.Quantity - quantity
				if quantity > 0 {
					result.Changes = append(result.Changes, Change{printing.Card.ID, Main, quantity})
				}
			}
		}
		if len(result.Changes) == 0 {
			return nil
		}
		return applyChanges(ctx, tx, id, result.Changes)
	})
	return result, err
}

// readCopies answers only what matters for the number of copies.
func readCopies(ctx context.Context, db store.DB, format string, copies []Copies) ([]Card, error) {
	ids := make([]string, len(copies))
	for index, each := range copies {
		ids[index] = each.CardID
	}
	rows, err := db.Query(ctx, `
		SELECT id, oracle_id, type_line, oracle_text, coalesce(legalities ->> $2, '')
		FROM cards WHERE id = ANY ($1)`, ids, format)
	if err != nil {
		return nil, err
	}
	known := map[string]Card{}
	var next Card
	if _, err := pgx.ForEachRow(rows,
		[]any{&next.Card.ID, &next.Card.OracleID, &next.Card.TypeLine, &next.Card.OracleText, &next.Legality},
		func() error {
			known[next.Card.ID] = next
			return nil
		}); err != nil {
		return nil, err
	}
	found := make([]Card, len(copies))
	for index, each := range copies {
		card, ok := known[each.CardID]
		if !ok {
			return nil, apperr.NotFound("unknownCard")
		}
		card.Quantity = each.Quantity
		found[index] = card
	}
	return found, nil
}

func applyChanges(ctx context.Context, tx pgx.Tx, deckID int, changes []Change) error {
	type key struct {
		section Section
		cardID  string
	}
	cardIDs := make([]string, len(changes))
	for index, change := range changes {
		cardIDs[index] = change.CardID
	}
	names, current := map[string]string{}, map[key]int{}
	var name string
	var at key
	var quantity int

	rows, err := tx.Query(ctx, "SELECT id, name FROM cards WHERE id = ANY ($1)", cardIDs)
	if err != nil {
		return err
	}
	if _, err := pgx.ForEachRow(rows, []any{&at.cardID, &name}, func() error {
		names[at.cardID] = name
		return nil
	}); err != nil {
		return err
	}
	rows, err = tx.Query(ctx, "SELECT section, card_id, quantity FROM deck_cards WHERE deck_id = $1", deckID)
	if err != nil {
		return err
	}
	if _, err := pgx.ForEachRow(rows, []any{&at.section, &at.cardID, &quantity}, func() error {
		current[at] = quantity
		return nil
	}); err != nil {
		return err
	}

	changed := map[key]int{}
	for _, change := range changes {
		name, isKnown := names[change.CardID]
		if !isKnown {
			return apperr.NotFound("unknownCard")
		}
		at := key{change.Section, change.CardID}
		current[at] += change.Quantity
		changed[at] = current[at]
		if current[at] < 0 {
			return apperr.Conflict("notEnoughInDeck", apperr.Params{"card": name})
		}
	}
	var sections []Section
	var ids []string
	var quantities []int
	for at, quantity := range changed {
		sections, ids, quantities = append(sections, at.section), append(ids, at.cardID), append(quantities, quantity)
	}
	batch := &pgx.Batch{}
	batch.Queue(`
		DELETE FROM deck_cards
		USING unnest($2::text[], $3::text[], $4::integer[]) AS changed (section, card_id, quantity)
		WHERE deck_id = $1 AND deck_cards.section = changed.section AND deck_cards.card_id = changed.card_id
		  AND changed.quantity = 0`, deckID, sections, ids, quantities)
	batch.Queue(`
		INSERT INTO deck_cards (deck_id, section, card_id, quantity)
		SELECT $1, * FROM unnest($2::text[], $3::text[], $4::integer[]) AS changed (section, card_id, quantity)
		WHERE changed.quantity > 0
		ON CONFLICT (deck_id, section, card_id) DO UPDATE SET quantity = excluded.quantity`,
		deckID, sections, ids, quantities)
	batch.Queue("UPDATE decks SET updated_at = date_trunc('milliseconds', clock_timestamp()) WHERE id = $1", deckID)
	return tx.SendBatch(ctx, batch).Close()
}
