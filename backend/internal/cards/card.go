// Package cards knows every printed card: how they are stored, searched and found by name.
package cards

import (
	"context"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

var (
	Colors   = []string{"W", "U", "B", "R", "G"}
	Rarities = []string{"common", "uncommon", "rare", "mythic", "special", "bonus"}
	Formats  = []string{
		"standard", "pioneer", "modern", "legacy", "vintage", "commander", "pauper", "paupercommander", "brawl",
		"oathbreaker", "premodern", "oldschool",
	}
	Finishes  = []string{"nonfoil", "foil", "etched"}
	Languages = []string{"en", "de", "fr", "it", "es", "pt", "ja", "ko", "ru", "zhs", "zht"}
)

// Card is one printing of a card, as it is stored.
type Card struct {
	ID              string            `db:"id"`
	OracleID        string            `db:"oracle_id"`
	Name            string            `db:"name"`
	SearchName      string            `db:"search_name"`
	FlavorName      *string           `db:"flavor_name"`
	SearchFlavor    string            `db:"search_flavor"`
	IsExtra         bool              `db:"is_extra"`
	SetCode         string            `db:"set_code"`
	SetName         string            `db:"set_name"`
	CollectorNumber string            `db:"collector_number"`
	Number          int               `db:"number"`
	ReleasedAt      string            `db:"released_at"`
	SetDay          string            `db:"set_day"`
	Rarity          string            `db:"rarity"`
	ManaCost        string            `db:"mana_cost"`
	CMC             float64           `db:"cmc"`
	TypeLine        string            `db:"type_line"`
	OracleText      string            `db:"oracle_text"`
	Colors          int               `db:"colors"`
	ColorIdentity   int               `db:"color_identity"`
	Power           *string           `db:"power"`
	Toughness       *string           `db:"toughness"`
	Loyalty         *string           `db:"loyalty"`
	Artist          *string           `db:"artist"`
	Finishes        []string          `db:"finishes"`
	Legalities      map[string]string `db:"legalities"`
	ImageThumb      *string           `db:"image_thumb"`
	ImageGrid       *string           `db:"image_grid"`
	ImageFront      *string           `db:"image_front"`
	ImageBack       *string           `db:"image_back"`
	EUR             *float64          `db:"eur"`
	EURFoil         *float64          `db:"eur_foil"`
	EUREtched       *float64          `db:"eur_etched"`
	ScryfallURL     *string           `db:"scryfall_url"`
	CardmarketURL   *string           `db:"cardmarket_url"`
	IllustrationID  string            `db:"illustration_id"`
	Look            string            `db:"look"`
	HasImage        bool              `db:"has_image"`
	IsEnglish       bool              `db:"is_english"`
	IsPlain         bool              `db:"is_plain"`
}

// ColumnNames are the columns that are written. PostgreSQL works out the others.
var ColumnNames = []string{
	"id", "oracle_id", "name", "search_name", "flavor_name", "search_flavor", "is_extra", "set_code", "set_name",
	"collector_number", "number", "released_at", "set_day", "rarity", "mana_cost", "cmc", "type_line", "oracle_text",
	"colors", "color_identity", "power", "toughness", "loyalty", "artist", "finishes", "legalities", "image_thumb",
	"image_grid", "image_front", "image_back", "eur", "eur_foil", "eur_etched", "scryfall_url", "cardmarket_url",
	"illustration_id", "look", "has_image", "is_english", "is_plain",
}

// Columns selects a Card. Use it with pgx.RowToStructByName[Card] or together with other columns.
var Columns = "cards." + strings.Join(ColumnNames, ", cards.")

// Values are in the order of ColumnNames.
func (c Card) Values() []any {
	return []any{
		c.ID, c.OracleID, c.Name, c.SearchName, c.FlavorName, c.SearchFlavor, c.IsExtra, c.SetCode, c.SetName,
		c.CollectorNumber, c.Number, c.ReleasedAt, c.SetDay, c.Rarity, c.ManaCost, c.CMC, c.TypeLine, c.OracleText,
		c.Colors, c.ColorIdentity, c.Power, c.Toughness, c.Loyalty, c.Artist, c.Finishes, c.Legalities, c.ImageThumb,
		c.ImageGrid, c.ImageFront, c.ImageBack, c.EUR, c.EURFoil, c.EUREtched, c.ScryfallURL, c.CardmarketURL,
		c.IllustrationID, c.Look, c.HasImage, c.IsEnglish, c.IsPlain,
	}
}

// Price is the same as the column price.
func (c Card) Price() *float64 {
	for _, price := range []*float64{c.EUR, c.EURFoil, c.EUREtched} {
		if price != nil {
			return price
		}
	}
	return nil
}

// Read answers the cards for a condition such as "WHERE cards.id = $1".
func Read(ctx context.Context, db store.DB, condition string, args ...any) ([]Card, error) {
	rows, err := db.Query(ctx, "SELECT "+Columns+" FROM cards "+condition, args...)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[Card])
}

// Summary is what lists show about a card.
type Summary struct {
	ID       string `json:"id"`
	OracleID string `json:"oracleId"`
	Name     string `json:"name"`
	// FlavorName is the name printed on the card when it is another one, for example "Godzilla, King of the Monsters".
	FlavorName      *string  `json:"flavorName"`
	ManaCost        string   `json:"manaCost"`
	TypeLine        string   `json:"typeLine"`
	OracleText      string   `json:"oracleText"`
	Rarity          string   `json:"rarity"`
	SetCode         string   `json:"setCode"`
	SetName         string   `json:"setName"`
	CollectorNumber string   `json:"collectorNumber"`
	Colors          []string `json:"colors"`
	Finishes        []string `json:"finishes"`
	Image           *string  `json:"image"`
	Price           *float64 `json:"price"`
	Printings       int      `json:"printings"`
	// Owned are the copies in all collections: of this printing when printings are listed one by one, otherwise of the card.
	Owned int `json:"owned"`
}

func (c Card) Summary() Summary {
	return Summary{
		ID: c.ID, OracleID: c.OracleID, Name: c.Name, FlavorName: c.FlavorName, ManaCost: c.ManaCost, TypeLine: c.TypeLine,
		OracleText: c.OracleText, Rarity: c.Rarity, SetCode: c.SetCode, SetName: c.SetName,
		CollectorNumber: c.CollectorNumber, Colors: ColorsFromMask(c.Colors), Finishes: c.Finishes, Image: c.ImageGrid,
		Price: c.Price(), Printings: 1,
	}
}

// ReadSummaries answers the cards with these IDs.
func ReadSummaries(ctx context.Context, db store.DB, ids []string) (map[string]Summary, error) {
	found, err := Read(ctx, db, "WHERE cards.id = ANY ($1)", ids)
	if err != nil {
		return nil, err
	}
	summaries := make(map[string]Summary, len(found))
	for _, card := range found {
		summaries[card.ID] = card.Summary()
	}
	return summaries, nil
}

// Cover is the card whose art stands for a collection or a deck.
type Cover struct {
	CardID string   `json:"cardId"`
	Name   string   `json:"name"`
	Artist *string  `json:"artist"`
	Image  *string  `json:"image"`
	Colors []string `json:"colors"`
}

// ReadCovers answers the covers with these card IDs.
func ReadCovers(ctx context.Context, db store.DB, ids []string) (map[string]*Cover, error) {
	rows, err := db.Query(ctx,
		"SELECT id, name, artist, coalesce(image_front, image_grid), colors FROM cards WHERE id = ANY ($1)", ids)
	if err != nil {
		return nil, err
	}
	covers := map[string]*Cover{}
	for rows.Next() {
		var cover Cover
		var mask int
		if err := rows.Scan(&cover.CardID, &cover.Name, &cover.Artist, &cover.Image, &mask); err != nil {
			return nil, err
		}
		cover.Colors = ColorsFromMask(mask)
		covers[cover.CardID] = &cover
	}
	return covers, rows.Err()
}

// AssertExists fails for the ID of an unknown card.
func AssertExists(ctx context.Context, db store.DB, id string) error {
	var exists bool
	if err := db.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM cards WHERE id = $1)", id).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return apperr.NotFound("unknownCard")
	}
	return nil
}

// NumberOrder sorts by collector number, the newest set first.
func NumberOrder(desc bool) string {
	direction := "ASC"
	if desc {
		direction = "DESC"
	}
	return "cards.set_day DESC, cards.set_code, cards.number " + direction +
		", length(cards.collector_number) " + direction + ", cards.collector_number " + direction
}

// RefreshSetDays writes down for every card when the first cards of its set came out.
func RefreshSetDays(ctx context.Context, db store.DB) error {
	_, err := db.Exec(ctx, `
		UPDATE cards SET set_day = days.day
		FROM (SELECT set_code, min(released_at) AS day FROM cards GROUP BY set_code) AS days
		WHERE days.set_code = cards.set_code AND set_day <> days.day`)
	return err
}

func ColorMask(colors []string) int {
	mask := 0
	for _, color := range colors {
		if bit := slices.Index(Colors, color); bit >= 0 {
			mask |= 1 << bit
		}
	}
	return mask
}

func ColorsFromMask(mask int) []string {
	colors := []string{}
	for bit, color := range Colors {
		if mask&(1<<bit) != 0 {
			colors = append(colors, color)
		}
	}
	return colors
}
