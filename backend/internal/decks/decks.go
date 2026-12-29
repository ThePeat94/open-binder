// Package decks keeps the decks, checks their rules and compares them with the collections.
package decks

import (
	"cmp"
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/decktext"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type Section = decktext.Section

const (
	Commander = decktext.Commander
	Main      = decktext.Main
	Side      = decktext.Side
	Maybe     = decktext.Maybe
)

var Sections = []Section{Commander, Main, Side, Maybe}

// Optional is null in JSON when it is empty.
type Optional string

func (o Optional) MarshalJSON() ([]byte, error) {
	if o == "" {
		return []byte("null"), nil
	}
	return json.Marshal(string(o))
}

type Deck struct {
	ID     int      `json:"id"`
	Name   string   `json:"name"`
	Format Optional `json:"format"`
	// Built means that the deck exists in sleeves and uses its cards. Otherwise it is only an idea.
	Built    bool     `json:"built"`
	Note     string   `json:"note"`
	Labels   []string `json:"labels"`
	Pinned   bool     `json:"pinned"`
	Archived bool     `json:"archived"`
	// CoverCardID is empty when the commander or the most valuable card is the cover.
	CoverCardID Optional `json:"coverCardId"`
	// UpdatedAt is when the cards, the name or the description changed.
	UpdatedAt string `json:"updatedAt"`
}

type Card struct {
	Section  Section `json:"section"`
	Quantity int     `json:"quantity"`
	// Card is the chosen printing. Without a price of its own it gets the lowest one of the other printings, and Owned
	// counts copies of any printing.
	Card          cards.Summary `json:"card"`
	ManaValue     float64       `json:"manaValue"`
	ColorIdentity []string      `json:"colorIdentity"`
	// HasPower is true for creatures, and for the Vehicles and Spacecraft that can be a commander.
	HasPower bool `json:"hasPower"`
	// Legality says whether the chosen printing may be played in the format of the deck.
	Legality Optional `json:"legality"`
	// LegalInOtherPrinting only matters in Old School, where legality depends on the printing.
	LegalInOtherPrinting bool `json:"legalInOtherPrinting"`
	// PrintedAsUncommon is only looked up for Pauper Commander, where it decides who can be the commander.
	PrintedAsUncommon bool `json:"printedAsUncommon"`
}

type Summary struct {
	Deck
	// Cards are the commander and the main deck.
	Cards      int          `json:"cards"`
	Colors     []string     `json:"colors"`
	Commanders []string     `json:"commanders"`
	Cover      *cards.Cover `json:"cover"`
	// Price includes the sideboard.
	Price    float64   `json:"price"`
	Problems []Problem `json:"problems"`
	Missing  Missing   `json:"missing"`
	Borrowed int       `json:"borrowed"`
}

// Missing are copies over all cards, where Price leaves out the ones without a price.
type Missing struct {
	Cards        int     `json:"cards"`
	WithoutPrice int     `json:"withoutPrice"`
	Price        float64 `json:"price"`
}

type Detail struct {
	Summary
	List  []Card `json:"list"`
	Needs []Need `json:"needs"`
	Stats Stats  `json:"stats"`
}

// List answers the deck that changed last first.
func List(ctx context.Context, db store.DB) ([]Summary, error) {
	decks, err := read(ctx, db, "ORDER BY decks.updated_at DESC, decks.id DESC")
	if err != nil {
		return nil, err
	}
	details, err := describe(ctx, db, decks)
	if err != nil {
		return nil, err
	}
	summaries := make([]Summary, len(details))
	for index, detail := range details {
		summaries[index] = detail.Summary
	}
	return summaries, nil
}

func Get(ctx context.Context, db store.DB, id int) (Detail, error) {
	deck, err := Find(ctx, db, id)
	if err != nil {
		return Detail{}, err
	}
	details, err := describe(ctx, db, []Deck{deck})
	if err != nil {
		return Detail{}, err
	}
	return details[0], nil
}

func Find(ctx context.Context, db store.DB, id int) (Deck, error) {
	return one(read(ctx, db, "WHERE id = $1", id))
}

func one(decks []Deck, err error) (Deck, error) {
	if err != nil {
		return Deck{}, err
	}
	if len(decks) == 0 {
		return Deck{}, errGone()
	}
	return decks[0], nil
}

func errGone() error { return apperr.NotFound("deckGone") }

const columns = `decks.id, decks.name, coalesce(decks.format, ''), decks.built, decks.note, decks.labels, decks.pinned,
	decks.archived, coalesce(decks.cover_card_id, ''),
	to_char(decks.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`

func read(ctx context.Context, db store.DB, condition string, args ...any) ([]Deck, error) {
	return query(ctx, db, "SELECT "+columns+" FROM decks "+condition, args...)
}

func query(ctx context.Context, db store.DB, sql string, args ...any) ([]Deck, error) {
	rows, err := db.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Deck])
}

func describe(ctx context.Context, db store.DB, decks []Deck) ([]Detail, error) {
	lists, facts, err := readCards(ctx, db, decks)
	if err != nil {
		return nil, err
	}
	details := make([]Detail, len(decks))
	coverIDs := make([]string, len(decks))
	for index, deck := range decks {
		list := lists[deck.ID]
		details[index] = newDetail(deck, list, findNeeds(deck.ID, list, facts))
		coverIDs[index] = cmp.Or(string(deck.CoverCardID), faceOf(list))
	}
	covers, err := cards.ReadCovers(ctx, db, coverIDs)
	if err != nil {
		return nil, err
	}
	for index, id := range coverIDs {
		details[index].Cover = covers[id]
	}
	return details, nil
}

func newDetail(deck Deck, list []Card, needs []Need) Detail {
	stats := NewStats(list)
	summary := Summary{
		Deck: deck, Colors: []string{}, Commanders: []string{}, Price: stats.Price,
		Problems: Check(string(deck.Format), list),
	}
	played := filter(list, isPlayed)
	summary.Cards = count(played)
	for _, color := range cards.Colors {
		if slices.ContainsFunc(played, func(card Card) bool { return slices.Contains(card.Card.Colors, color) }) {
			summary.Colors = append(summary.Colors, color)
		}
	}
	for _, card := range list {
		if card.Section == Commander {
			summary.Commanders = append(summary.Commanders, card.Card.Name)
		}
	}
	for _, need := range needs {
		summary.Missing.Cards += need.Missing
		summary.Borrowed += need.Borrowed
		if need.Price == nil {
			summary.Missing.WithoutPrice += need.Missing
		} else {
			summary.Missing.Price += multiply(*need.Price, need.Missing)
		}
	}
	return Detail{Summary: summary, List: list, Needs: needs, Stats: stats}
}

// faceOf is the commander, otherwise the most valuable card, but a land only when there is nothing else.
func faceOf(list []Card) string {
	if len(list) == 0 {
		return ""
	}
	rank := func(card Card) int {
		rank := 0
		if card.Section != Commander {
			rank += 4
		}
		if !isPlayed(card) {
			rank += 2
		}
		if strings.Contains(card.Card.TypeLine, "Land") {
			rank++
		}
		return rank
	}
	face := slices.MinFunc(list, func(a, b Card) int {
		return cmp.Or(rank(a)-rank(b), cmp.Compare(priceOf(b), priceOf(a)))
	})
	return face.Card.ID
}

func priceOf(card Card) float64 {
	if card.Card.Price == nil {
		return 0
	}
	return *card.Card.Price
}

// readCards answers the cards of every deck, sorted by section and name, and what is known about them.
func readCards(ctx context.Context, db store.DB, decks []Deck) (map[int][]Card, map[string]cardFacts, error) {
	ids := make([]int, len(decks))
	lists := make(map[int][]Card, len(decks))
	formats := make(map[int]string, len(decks))
	for index, deck := range decks {
		ids[index], lists[deck.ID], formats[deck.ID] = deck.ID, []Card{}, string(deck.Format)
	}
	places, err := readPlaces(ctx, db, ids)
	if err != nil {
		return nil, nil, err
	}
	printings, err := cards.Read(ctx, db, `
		WHERE id IN (SELECT card_id FROM deck_cards WHERE deck_id = ANY ($1))
		ORDER BY search_name, released_at, id`, ids)
	if err != nil {
		return nil, nil, err
	}
	facts, err := readFacts(ctx, db, printings)
	if err != nil {
		return nil, nil, err
	}

	for _, printing := range printings {
		known := facts[printing.OracleID]
		card := Card{
			Card: printing.Summary(), ManaValue: printing.CMC, HasPower: printing.Power != nil,
			ColorIdentity: cards.ColorsFromMask(printing.ColorIdentity),
		}
		card.Card.Owned = known.owned
		if card.Card.Price == nil {
			card.Card.Price = known.price
		}
		for _, place := range places[printing.ID] {
			format := formats[place.deckID]
			card.Section, card.Quantity = place.section, place.quantity
			card.Legality = legalityOf(printing.Legalities, format)
			card.LegalInOtherPrinting = format == "oldschool" && known.isLegalInOldSchool
			card.PrintedAsUncommon = format == "paupercommander" && known.isPrintedAsUncommon
			lists[place.deckID] = append(lists[place.deckID], card)
		}
	}
	for _, list := range lists {
		slices.SortStableFunc(list, func(a, b Card) int {
			return slices.Index(Sections, a.Section) - slices.Index(Sections, b.Section)
		})
	}
	return lists, facts, nil
}

func legalityOf(legalities map[string]string, format string) Optional {
	if format == "" {
		return ""
	}
	return Optional(cmp.Or(legalities[format], "not_legal"))
}

type place struct {
	deckID   int
	section  Section
	quantity int
}

// readPlaces answers for every printing where it is.
func readPlaces(ctx context.Context, db store.DB, deckIDs []int) (map[string][]place, error) {
	rows, err := db.Query(ctx,
		"SELECT card_id, deck_id, section, quantity FROM deck_cards WHERE deck_id = ANY ($1)", deckIDs)
	if err != nil {
		return nil, err
	}
	places := map[string][]place{}
	var cardID string
	var next place
	_, err = pgx.ForEachRow(rows, []any{&cardID, &next.deckID, &next.section, &next.quantity}, func() error {
		places[cardID] = append(places[cardID], next)
		return nil
	})
	return places, err
}
