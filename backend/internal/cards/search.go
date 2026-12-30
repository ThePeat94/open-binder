package cards

import (
	"context"
	"fmt"
	"maps"
	"slices"

	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

var Sorts = []string{"name", "cmc", "price", "released", "number"}

// orders has the columns that decide the order, and the order itself. The columns become the texts from shown[2] on.
var orders = map[string]struct{ columns, by string }{
	"name":     {"search_name, released_at", "shown[2] %[1]s, shown[3] DESC"},
	"cmc":      {"search_name, released_at, cmc::text", "shown[4]::float8 %[1]s, shown[2], shown[3] DESC"},
	"price":    {"search_name, released_at, price::text", "shown[4]::float8 %[1]s NULLS LAST, shown[2], shown[3] DESC"},
	"released": {"search_name, released_at", "shown[3] %[1]s, shown[2]"},
	"number": {
		"set_day, set_code, number::text, collector_number",
		"shown[2] DESC, shown[3], shown[4]::integer %[1]s, length(shown[5]) %[1]s, shown[5] %[1]s",
	},
}

type Search struct {
	Query        string
	Sort         string
	IsDescending bool
	// IsForPrints lists every printing. Otherwise one printing stands for each card.
	IsForPrints bool
	// Deck shows the printing that this deck has or should get, instead of one from the newest set. Zero is no deck.
	Deck   int
	Offset int
	Limit  int
}

type Page struct {
	Total int       `json:"total"`
	Cards []Summary `json:"cards"`
}

// SearchCards answers one page of the cards for a search text.
func SearchCards(ctx context.Context, db store.DB, search Search) (Page, error) {
	matches, err := findMatches(ctx, db, search)
	if err != nil || len(matches) == 0 {
		return Page{Cards: []Summary{}}, err
	}
	ids := make([]string, len(matches))
	for index, match := range matches {
		ids[index] = match.ID
	}
	summaries, err := ReadSummaries(ctx, db, ids)
	if err != nil {
		return Page{}, err
	}
	owned, err := readOwned(ctx, db, summaries, search.IsForPrints)
	if err != nil {
		return Page{}, err
	}
	page := Page{Total: matches[0].Total, Cards: make([]Summary, len(matches))}
	for index, match := range matches {
		card := summaries[match.ID]
		card.Printings, card.Owned = match.Printings, owned[card.OracleID]
		if search.IsForPrints {
			card.Owned = owned[card.ID]
		}
		page.Cards[index] = card
	}
	return page, nil
}

type match struct {
	ID        string
	Printings int
	Total     int
}

func findMatches(ctx context.Context, db store.DB, search Search) ([]match, error) {
	condition, args := Condition(search.Query, Scope{IsForPrints: search.IsForPrints})
	args["deck"], args["limit"], args["offset"] = search.Deck, search.Limit, search.Offset
	order, direction := orders[search.Sort], "ASC"
	if search.IsDescending {
		direction = "DESC"
	}
	// The largest array belongs to the printing that is shown, so its order comes along without a second look at it.
	shown, printings, groups := "ARRAY[id, "+order.columns+"]", "1", ""
	if !search.IsForPrints {
		first := "shown_first"
		if search.Deck != 0 {
			first = `(id IN (SELECT card_id FROM deck_cards WHERE deck_id = @deck))::integer::text ||
				(set_code <> 'sum')::integer::text || deck_first`
		}
		shown, printings, groups = "max(ARRAY["+first+", "+order.columns+"])", "count(*)", "GROUP BY oracle_id"
	}
	sql := fmt.Sprintf(`
		SELECT right(shown[1], 36) AS id, printings, count(*) OVER () AS total
		FROM (SELECT %s AS shown, %s AS printings FROM cards WHERE %s %s) AS matches
		ORDER BY %s, id
		LIMIT @limit OFFSET @offset`,
		shown, printings, condition, groups, fmt.Sprintf(order.by, direction))
	// The best plan depends on the search text, so PostgreSQL must not prepare one for all of them.
	rows, err := db.Query(ctx, sql, pgx.QueryExecModeCacheDescribe, args)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[match])
}

// readOwned answers the copies in all collections by the ID of the printing or of the card.
func readOwned(ctx context.Context, db store.DB, shown map[string]Summary, isForPrints bool) (map[string]int, error) {
	view, key := "owned_cards", "oracle_id"
	ids := make([]string, 0, len(shown))
	for _, card := range shown {
		ids = append(ids, card.OracleID)
	}
	if isForPrints {
		view, key, ids = "owned_prints", "card_id", slices.Collect(maps.Keys(shown))
	}
	rows, err := db.Query(ctx, fmt.Sprintf("SELECT %[1]s, quantity FROM %[2]s WHERE %[1]s = ANY ($1)", key, view), ids)
	if err != nil {
		return nil, err
	}
	var id string
	var quantity int
	owned := map[string]int{}
	_, err = pgx.ForEachRow(rows, []any{&id, &quantity}, func() error {
		owned[id] = quantity
		return nil
	})
	return owned, err
}

type Printing struct {
	ID              string   `json:"id"`
	FlavorName      *string  `json:"flavorName"`
	SetCode         string   `json:"setCode"`
	SetName         string   `json:"setName"`
	CollectorNumber string   `json:"collectorNumber"`
	ReleasedAt      string   `json:"releasedAt"`
	Rarity          string   `json:"rarity"`
	Finishes        []string `json:"finishes"`
	EUR             *float64 `json:"eur"`
	EURFoil         *float64 `json:"eurFoil"`
	EUREtched       *float64 `json:"eurEtched"`
	Owned           int      `json:"owned"`
}

// Detail is everything about one printing, together with all printings of the same card.
type Detail struct {
	Printing
	OracleID      string            `json:"oracleId"`
	Name          string            `json:"name"`
	ManaCost      string            `json:"manaCost"`
	TypeLine      string            `json:"typeLine"`
	OracleText    string            `json:"oracleText"`
	Colors        []string          `json:"colors"`
	Power         *string           `json:"power"`
	Toughness     *string           `json:"toughness"`
	Loyalty       *string           `json:"loyalty"`
	Artist        *string           `json:"artist"`
	Legalities    map[string]string `json:"legalities"`
	Images        []string          `json:"images"`
	ScryfallURL   *string           `json:"scryfallUrl"`
	CardmarketURL *string           `json:"cardmarketUrl"`
	Printings     []Printing        `json:"printings"`
}

// GetCard answers nil for an unknown card.
func GetCard(ctx context.Context, db store.DB, id string) (*Detail, error) {
	found, err := Read(ctx, db, "WHERE cards.id = $1", id)
	if err != nil || len(found) == 0 {
		return nil, err
	}
	card := found[0]
	rows, err := db.Query(ctx, `
		SELECT id, flavor_name, set_code, set_name, collector_number, released_at, rarity, finishes, eur, eur_foil,
		  eur_etched, coalesce((SELECT quantity FROM owned_prints WHERE card_id = cards.id), 0) AS owned
		FROM cards WHERE oracle_id = $1
		ORDER BY released_at DESC, set_code, collector_number, id`, card.OracleID)
	if err != nil {
		return nil, err
	}
	printings, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Printing])
	if err != nil {
		return nil, err
	}
	images := []string{}
	for _, image := range []*string{card.ImageFront, card.ImageBack} {
		if image != nil {
			images = append(images, *image)
		}
	}
	shown := slices.IndexFunc(printings, func(printing Printing) bool { return printing.ID == id })
	return &Detail{
		Printing: printings[shown], OracleID: card.OracleID, Name: card.Name, ManaCost: card.ManaCost,
		TypeLine: card.TypeLine, OracleText: card.OracleText, Colors: ColorsFromMask(card.Colors), Power: card.Power,
		Toughness: card.Toughness, Loyalty: card.Loyalty, Artist: card.Artist, Legalities: card.Legalities,
		Images: images, ScryfallURL: card.ScryfallURL, CardmarketURL: card.CardmarketURL, Printings: printings,
	}, nil
}
