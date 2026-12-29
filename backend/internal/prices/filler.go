package prices

import (
	"context"
	"maps"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

const (
	fillStepSize = 500
	// A day that only a few cards have a price for is a leftover in the file, not a day of price data.
	minShareOfBestDay = 0.1
)

type recordedDays struct {
	known []int
	// own are the days that this app has recorded itself, up to the latest one.
	own    map[int]bool
	latest int
}

func readRecordedDays(ctx context.Context, db store.DB) (recordedDays, error) {
	recorded := recordedDays{own: map[int]bool{}}
	rows, err := db.Query(ctx, "SELECT day, source = 'scryfall' FROM price_days ORDER BY day")
	if err != nil {
		return recorded, err
	}
	var day int
	var isOwn bool
	_, err = pgx.ForEachRow(rows, []any{&day, &isOwn}, func() error {
		recorded.known = append(recorded.known, day)
		if isOwn {
			recorded.own[day] = true
			recorded.latest = day
		}
		return nil
	})
	return recorded, err
}

type importedCard struct {
	id     string
	prices [3]dailyPrices
}

// filler puts the imported prices between the recorded ones, some cards at a time.
type filler struct {
	db          store.DB
	recorded    recordedDays
	cardsPerDay map[int]int
	done        map[string]bool
	waiting     []importedCard
}

func (f *filler) add(ctx context.Context, id string, prices [3]dailyPrices) error {
	f.done[id] = true
	days := maps.Clone(prices[0])
	maps.Copy(days, prices[1])
	maps.Copy(days, prices[2])
	for day := range days {
		f.cardsPerDay[day]++
	}
	return f.queue(ctx, importedCard{id, prices})
}

func (f *filler) queue(ctx context.Context, card importedCard) error {
	f.waiting = append(f.waiting, card)
	if len(f.waiting) < fillStepSize {
		return nil
	}
	return f.flush(ctx)
}

// finish shows the new days only now, so that a backfill that stops halfway changes nothing.
func (f *filler) finish(ctx context.Context) error {
	if len(f.done) == 0 {
		return apperr.BadRequest("noEuroPrices", nil)
	}
	rows, err := f.db.Query(ctx, "SELECT card_id FROM price_history")
	if err != nil {
		return err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	for _, id := range ids {
		if f.done[id] {
			continue
		}
		if err := f.queue(ctx, importedCard{id: id}); err != nil {
			return err
		}
	}
	if err := f.flush(ctx); err != nil {
		return err
	}
	enough := float64(slices.Max(slices.Collect(maps.Values(f.cardsPerDay)))) * minShareOfBestDay
	var days []int
	for day, cards := range f.cardsPerDay {
		if day < f.recorded.latest && float64(cards) >= enough {
			days = append(days, day)
		}
	}
	_, err = f.db.Exec(ctx, `
		INSERT INTO price_days (day, source) SELECT unnest($1::integer[]), 'mtgjson' ON CONFLICT (day) DO NOTHING`, days)
	return err
}

func (f *filler) flush(ctx context.Context) error {
	days := slices.Concat(f.recorded.known, slices.Collect(maps.Keys(f.cardsPerDay)))
	days = slices.DeleteFunc(days, func(day int) bool { return day > f.recorded.latest })
	slices.Sort(days)
	days = slices.Compact(days)

	cards := f.waiting
	f.waiting = nil
	return pgx.BeginFunc(ctx, f.db, func(tx pgx.Tx) error {
		if err := lockHistory(ctx, tx); err != nil {
			return err
		}
		saved, err := readPacked(ctx, tx, cards)
		if err != nil {
			return err
		}
		var changed histories
		for _, card := range cards {
			before, isCard := saved[card.id]
			if !isCard {
				continue
			}
			var after packedPrices
			for finish := range after {
				after[finish] = pack(f.merge(unpack(before[finish]), card.prices[finish], days))
			}
			if !after.isEmpty() && !after.equals(before) {
				changed.add(card.id, after)
			}
		}
		return changed.save(ctx, tx)
	})
}

func readPacked(ctx context.Context, db store.DB, imported []importedCard) (map[string]packedPrices, error) {
	ids := make([]string, len(imported))
	for index, card := range imported {
		ids[index] = card.id
	}
	rows, err := db.Query(ctx, `
		SELECT id, nonfoil, foil, etched FROM cards LEFT JOIN price_history ON card_id = id WHERE id = ANY ($1)`, ids)
	if err != nil {
		return nil, err
	}
	saved := make(map[string]packedPrices, len(ids))
	var id string
	var packed packedPrices
	_, err = pgx.ForEachRow(rows, []any{&id, &packed[0], &packed[1], &packed[2]}, func() error {
		saved[id] = packed
		return nil
	})
	return saved, err
}

// merge says that a card had no price on days that are known neither to this app nor for this card to MTGJSON.
func (f *filler) merge(changes []change, imported dailyPrices, days []int) []change {
	before := pricesOn(changes, days)
	var merged []change
	for index, day := range days {
		cents := noPrice
		if _, isKnown := slices.BinarySearch(f.recorded.known, day); isKnown {
			cents = before[index]
		}
		if price, ok := imported[day]; ok && !f.recorded.own[day] {
			cents = price
		}
		if cents != lastPrice(merged) {
			merged = append(merged, change{day, cents})
		}
	}
	for _, later := range changes {
		if later.day > f.recorded.latest {
			merged = append(merged, later)
		}
	}
	return merged
}
