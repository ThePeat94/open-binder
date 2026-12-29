package decks

import (
	"context"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

// Need is how many copies of a card the deck needs outside of "maybe", compared with the copies in all collections.
type Need struct {
	OracleID string `json:"oracleId"`
	Name     string `json:"name"`
	Needed   int    `json:"needed"`
	// Owned are copies of any printing.
	Owned int `json:"owned"`
	// Missing are copies to buy. There are none of the basic lands, which hardly anyone keeps track of.
	Missing int `json:"missing"`
	// Borrowed are owned copies this deck needs although other built decks already use them.
	Borrowed int `json:"borrowed"`
	// OtherDecks are the built ones with this card.
	OtherDecks []OtherDeck `json:"otherDecks"`
	// Price is the lowest for one copy in any printing.
	Price *float64 `json:"price"`
}

type OtherDeck struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Quantity int    `json:"quantity"`
}

// cardFacts are the same for all printings of a card.
type cardFacts struct {
	owned               int
	price               *float64
	isPrintedAsUncommon bool
	isLegalInOldSchool  bool
	usedBy              []OtherDeck
}

func readFacts(ctx context.Context, db store.DB, printings []cards.Card) (map[string]cardFacts, error) {
	oracleIDs := make([]string, len(printings))
	for index, printing := range printings {
		oracleIDs[index] = printing.OracleID
	}
	slices.Sort(oracleIDs)
	oracleIDs = slices.Compact(oracleIDs)

	rows, err := db.Query(ctx, `
		SELECT oracle_id, coalesce(sum(owned_prints.quantity), 0), min(real_price) FILTER (WHERE NOT is_extra),
		  bool_or(rarity = 'uncommon'), coalesce(bool_or(legalities ->> 'oldschool' IN ('legal', 'restricted')), false)
		FROM cards LEFT JOIN owned_prints ON owned_prints.card_id = cards.id
		WHERE oracle_id = ANY ($1) GROUP BY oracle_id`, oracleIDs)
	if err != nil {
		return nil, err
	}
	facts := make(map[string]cardFacts, len(oracleIDs))
	var oracleID string
	var next cardFacts
	if _, err := pgx.ForEachRow(rows,
		[]any{&oracleID, &next.owned, &next.price, &next.isPrintedAsUncommon, &next.isLegalInOldSchool},
		func() error {
			facts[oracleID] = next
			return nil
		}); err != nil {
		return nil, err
	}
	return facts, readUses(ctx, db, facts, oracleIDs)
}

// readUses adds the decks that use the cards. Only built ones do.
func readUses(ctx context.Context, db store.DB, facts map[string]cardFacts, oracleIDs []string) error {
	rows, err := db.Query(ctx, `
		SELECT cards.oracle_id, decks.id, decks.name, sum(quantity)
		FROM deck_cards JOIN cards ON cards.id = card_id JOIN decks ON decks.id = deck_id
		WHERE built AND section <> 'maybe' AND oracle_id = ANY ($1)
		GROUP BY cards.oracle_id, decks.id ORDER BY decks.name, decks.id`, oracleIDs)
	if err != nil {
		return err
	}
	var oracleID string
	var deck OtherDeck
	_, err = pgx.ForEachRow(rows, []any{&oracleID, &deck.ID, &deck.Name, &deck.Quantity}, func() error {
		known := facts[oracleID]
		known.usedBy = append(known.usedBy, deck)
		facts[oracleID] = known
		return nil
	})
	return err
}

func findNeeds(deckID int, list []Card, facts map[string]cardFacts) []Need {
	groups := groupByCard(filter(list, func(card Card) bool { return card.Section != Maybe }))
	needs := make([]Need, len(groups))
	for index, copies := range groups {
		card := copies[0].Card
		known := facts[card.OracleID]
		need := Need{
			OracleID: card.OracleID, Name: card.Name, Needed: count(copies), Owned: known.owned, Price: known.price,
			OtherDecks: []OtherDeck{},
		}
		free := need.Owned
		for _, deck := range known.usedBy {
			if deck.ID != deckID {
				need.OtherDecks = append(need.OtherDecks, deck)
				free -= deck.Quantity
			}
		}
		if !strings.HasPrefix(card.TypeLine, "Basic Land — ") {
			need.Missing = max(0, need.Needed-need.Owned)
			need.Borrowed = max(0, min(need.Needed, need.Owned)-max(0, free))
		}
		needs[index] = need
	}
	return needs
}

// CardDeck is a deck that contains a card in any printing.
type CardDeck struct {
	ID       int     `json:"id"`
	Name     string  `json:"name"`
	Built    bool    `json:"built"`
	Section  Section `json:"section"`
	Quantity int     `json:"quantity"`
}

func CardDecks(ctx context.Context, db store.DB, oracleID string) ([]CardDeck, error) {
	rows, err := db.Query(ctx, `
		SELECT decks.id, decks.name, built, section, sum(quantity)
		FROM cards JOIN deck_cards ON card_id = cards.id JOIN decks ON decks.id = deck_id
		WHERE oracle_id = $1
		GROUP BY decks.id, section ORDER BY decks.name, decks.id, section`, oracleID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[CardDeck])
}
