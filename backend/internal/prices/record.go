// Package prices keeps what every card cost on earlier days.
package prices

import (
	"bytes"
	"context"
	"fmt"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

const cardsPerStep = 5000

// packedPrices are in the order of cards.Finishes, nil for a finish without any price.
type packedPrices [3][]byte

func (p packedPrices) isEmpty() bool { return p[0] == nil && p[1] == nil && p[2] == nil }

func (p packedPrices) equals(other packedPrices) bool {
	return bytes.Equal(p[0], other[0]) && bytes.Equal(p[1], other[1]) && bytes.Equal(p[2], other[2])
}

// lockHistory lets only one job at a time change prices, since each of them reads what it changes.
func lockHistory(ctx context.Context, tx pgx.Tx) error {
	_, err := tx.Exec(ctx, "LOCK TABLE price_history IN SHARE ROW EXCLUSIVE MODE")
	return err
}

// Record adds the prices of the current cards to the history, for the day this data is from.
func Record(ctx context.Context, db store.DB) error {
	updatedAt, err := store.GetMeta(ctx, db, "cards_updated_at")
	if err != nil || updatedAt == "" {
		return err
	}
	moment, err := time.Parse(time.RFC3339, updatedAt)
	if err != nil {
		return fmt.Errorf("the date of the cards: %w", err)
	}
	day := toDay(moment)
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		if err := lockHistory(ctx, tx); err != nil {
			return err
		}
		for lastID, isDone := "", false; !isDone; {
			if lastID, isDone, err = recordStep(ctx, tx, day, lastID); err != nil {
				return err
			}
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO price_days (day, source) VALUES ($1, 'scryfall')
			ON CONFLICT (day) DO UPDATE SET source = excluded.source`, day)
		return err
	})
}

// recordStep goes on behind the last ID, because all prices together need too much memory.
func recordStep(ctx context.Context, tx pgx.Tx, day int, lastID string) (string, bool, error) {
	rows, err := tx.Query(ctx, `
		SELECT id, eur, eur_foil, eur_etched, nonfoil, foil, etched
		FROM cards LEFT JOIN price_history ON card_id = id
		WHERE id > $1 ORDER BY id LIMIT $2`, lastID, cardsPerStep)
	if err != nil {
		return "", false, err
	}
	var changed histories
	var current [3]*float64
	var before packedPrices
	fields := []any{&lastID, &current[0], &current[1], &current[2], &before[0], &before[1], &before[2]}
	tag, err := pgx.ForEachRow(rows, fields, func() error {
		var after packedPrices
		for finish, price := range current {
			after[finish] = pack(setPrice(unpack(before[finish]), day, toCents(price)))
		}
		if !after.equals(before) {
			changed.add(lastID, after)
		}
		return nil
	})
	if err != nil {
		return "", false, err
	}
	return lastID, tag.RowsAffected() < cardsPerStep, changed.save(ctx, tx)
}

// histories are the prices of several cards, column by column as the database takes them.
type histories struct {
	cardIDs  []string
	finishes [3][][]byte
}

func (h *histories) add(cardID string, prices packedPrices) {
	h.cardIDs = append(h.cardIDs, cardID)
	for finish, packed := range prices {
		h.finishes[finish] = append(h.finishes[finish], packed)
	}
}

func (h *histories) save(ctx context.Context, db store.DB) error {
	if len(h.cardIDs) == 0 {
		return nil
	}
	_, err := db.Exec(ctx, `
		INSERT INTO price_history (card_id, nonfoil, foil, etched)
		SELECT * FROM unnest($1::text[], $2::bytea[], $3::bytea[], $4::bytea[])
		ON CONFLICT (card_id) DO UPDATE SET nonfoil = excluded.nonfoil, foil = excluded.foil, etched = excluded.etched`,
		h.cardIDs, h.finishes[0], h.finishes[1], h.finishes[2])
	return err
}
