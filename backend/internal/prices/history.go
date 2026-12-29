package prices

import (
	"cmp"
	"context"
	"errors"
	"math"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type History struct {
	// Days are all days with recorded prices since the card got its first one. Other days are unknown.
	Days   []string `json:"days"`
	Series []Series `json:"series"`
}

// Series has one price per day, nil when there was none on that day.
type Series struct {
	Finish string     `json:"finish"`
	Prices []*float64 `json:"prices"`
}

func ReadHistory(ctx context.Context, db store.DB, cardID string) (History, error) {
	history := History{Days: []string{}, Series: []Series{}}
	var packed packedPrices
	err := db.QueryRow(ctx, "SELECT nonfoil, foil, etched FROM price_history WHERE card_id = $1", cardID).
		Scan(&packed[0], &packed[1], &packed[2])
	if errors.Is(err, pgx.ErrNoRows) {
		return history, nil
	}
	if err != nil {
		return history, err
	}
	days, err := readDays(ctx, db)
	if err != nil {
		return history, err
	}
	hasPrice := func(cents int) bool { return cents != noPrice }
	first := len(days)
	var all [3][]int
	for finish := range all {
		all[finish] = pricesOn(unpack(packed[finish]), days)
		if index := slices.IndexFunc(all[finish], hasPrice); index >= 0 {
			first = min(first, index)
		}
	}
	for finish, prices := range all {
		if !slices.ContainsFunc(prices, hasPrice) {
			continue
		}
		series := Series{Finish: cards.Finishes[finish]}
		for _, cents := range prices[first:] {
			var price *float64
			if hasPrice(cents) {
				price = new(toEuros(cents))
			}
			series.Prices = append(series.Prices, price)
		}
		history.Series = append(history.Series, series)
	}
	history.Days = toDates(days[first:])
	return history, nil
}

func readDays(ctx context.Context, db store.DB) ([]int, error) {
	rows, err := db.Query(ctx, "SELECT day FROM price_days ORDER BY day")
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[int])
}

func toDates(days []int) []string {
	dates := make([]string, len(days))
	for index, day := range days {
		dates[index] = toDate(day)
	}
	return dates
}

type ownedPrint struct {
	cardID   string
	finish   string
	quantity int
	cents    []int
}

// readOwned counts the copies per printing and finish, with the prices of the given days. Without a collection it
// answers those of all collections.
func readOwned(ctx context.Context, db store.DB, collection *int, days []int) ([]ownedPrint, error) {
	rows, err := db.Query(ctx, `
		SELECT entries.card_id, finish, sum(quantity),
		  CASE finish WHEN 'foil' THEN foil WHEN 'etched' THEN etched ELSE nonfoil END
		FROM entries LEFT JOIN price_history ON price_history.card_id = entries.card_id
		WHERE $1::bigint IS NULL OR collection_id = $1
		GROUP BY entries.card_id, finish, price_history.card_id
		ORDER BY entries.card_id, finish`, collection)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (ownedPrint, error) {
		var owned ownedPrint
		var packed []byte
		err := row.Scan(&owned.cardID, &owned.finish, &owned.quantity, &packed)
		owned.cents = pricesOn(unpack(packed), days)
		return owned, err
	})
}

// Value is what the cards of today's collection cost on earlier days, no matter when they were added.
type Value struct {
	Days   []string  `json:"days"`
	Values []float64 `json:"values"`
	Cards  int       `json:"cards"`
	// Unpriced are cards without a current price. They are not part of the values.
	Unpriced int `json:"unpriced"`
}

// ReadValue shows price changes and not purchases. For the same reason a card without a price on some day counts with
// its next known one.
func ReadValue(ctx context.Context, db store.DB, collection *int) (Value, error) {
	value := Value{Days: []string{}, Values: []float64{}}
	days, err := readDays(ctx, db)
	if err != nil {
		return value, err
	}
	owned, err := readOwned(ctx, db, collection, days)
	if err != nil {
		return value, err
	}
	totals := make([]int, len(days))
	for _, print := range owned {
		value.Cards += print.quantity
		if len(days) == 0 || print.cents[len(days)-1] == noPrice {
			value.Unpriced += print.quantity
			continue
		}
		price := noPrice
		for index, cents := range slices.Backward(print.cents) {
			if cents != noPrice {
				price = cents
			}
			totals[index] += price * print.quantity
		}
	}
	if value.Cards == value.Unpriced {
		return value, nil
	}
	value.Days = toDates(days)
	for _, total := range totals {
		value.Values = append(value.Values, toEuros(total))
	}
	return value, nil
}

type MoversSearch struct {
	Collection *int
	Days       int
	// ByAmount ranks by euros instead of percent.
	ByAmount bool
	// Min is in euros. Cards that were cheaper than this on both days are left out.
	Min   float64
	Limit int
}

type Mover struct {
	Card     cards.Summary `json:"card"`
	Finish   string        `json:"finish"`
	Quantity int           `json:"quantity"`
	Before   float64       `json:"before"`
	Now      float64       `json:"now"`
	// Change is for one copy, in euros.
	Change  float64 `json:"change"`
	Percent float64 `json:"percent"`
}

type Movers struct {
	// From and To are the compared days, nil while there is only one. They can differ from the wanted period when days are
	// missing.
	From   *string `json:"from"`
	To     *string `json:"to"`
	Gains  []Mover `json:"gains"`
	Losses []Mover `json:"losses"`
}

func ReadMovers(ctx context.Context, db store.DB, search MoversSearch) (Movers, error) {
	movers := Movers{Gains: []Mover{}, Losses: []Mover{}}
	days, err := readDays(ctx, db)
	if err != nil || len(days) < 2 {
		return movers, err
	}
	to := days[len(days)-1]
	from := slices.MinFunc(days[:len(days)-1], func(a, b int) int {
		return cmp.Compare(distance(to-search.Days, a), distance(to-search.Days, b))
	})
	movers.From, movers.To = new(toDate(from)), new(toDate(to))

	owned, err := readOwned(ctx, db, search.Collection, []int{from, to})
	if err != nil {
		return movers, err
	}
	for _, mover := range rank(owned, search) {
		list := &movers.Gains
		if mover.Change < 0 {
			list = &movers.Losses
		}
		if len(*list) < search.Limit {
			*list = append(*list, mover)
		}
	}
	return movers, fillInCards(ctx, db, movers.Gains, movers.Losses)
}

func distance(a, b int) int { return max(a-b, b-a) }

// rank puts the largest changes first. Of the cards it only knows the IDs.
func rank(owned []ownedPrint, search MoversSearch) []Mover {
	var movers []Mover
	for _, print := range owned {
		before, now := print.cents[0], print.cents[1]
		if before <= 0 || now <= 0 || before == now || float64(max(before, now)) < search.Min*100 {
			continue
		}
		movers = append(movers, Mover{
			Card: cards.Summary{ID: print.cardID}, Finish: print.finish, Quantity: print.quantity,
			Before: toEuros(before), Now: toEuros(now), Change: toEuros(now - before),
			Percent: float64(now-before) / float64(before) * 100,
		})
	}
	size := func(mover Mover) float64 {
		if search.ByAmount {
			return math.Abs(mover.Change)
		}
		return math.Abs(mover.Percent)
	}
	slices.SortStableFunc(movers, func(a, b Mover) int { return cmp.Compare(size(b), size(a)) })
	return movers
}

func fillInCards(ctx context.Context, db store.DB, lists ...[]Mover) error {
	var ids []string
	for _, mover := range slices.Concat(lists...) {
		ids = append(ids, mover.Card.ID)
	}
	summaries, err := cards.ReadSummaries(ctx, db, ids)
	if err != nil {
		return err
	}
	for _, list := range lists {
		for index := range list {
			list[index].Card = summaries[list[index].Card.ID]
		}
	}
	return nil
}
