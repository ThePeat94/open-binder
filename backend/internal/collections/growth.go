package collections

import (
	"context"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

// Growth is how many cards there were at the end of each day until today. It starts with the day before the first card.
type Growth struct {
	Days  []string `json:"days"`
	Cards []int    `json:"cards"`
}

// ReadGrowth covers all collections when there is none given, also those that are deleted by now.
func ReadGrowth(ctx context.Context, db store.DB, collection *int) (Growth, error) {
	growth := Growth{Days: []string{}, Cards: []int{}}
	rows, err := db.Query(ctx, `
		WITH changes AS (
		  SELECT day, sum(change) AS change FROM collection_days WHERE $1::bigint IS NULL OR collection_id = $1
		  GROUP BY day HAVING sum(change) <> 0
		)
		SELECT to_char(day, 'YYYY-MM-DD'), (sum(coalesce(change, 0)) OVER (ORDER BY day))::integer
		FROM generate_series((SELECT min(day) - 1 FROM changes)::timestamp, now() AT TIME ZONE 'UTC', '1 day') AS day
		LEFT JOIN changes USING (day)
		ORDER BY day`, collection)
	if err != nil {
		return growth, err
	}
	var day string
	var cards int
	_, err = pgx.ForEachRow(rows, []any{&day, &cards}, func() error {
		growth.Days, growth.Cards = append(growth.Days, day), append(growth.Cards, cards)
		return nil
	})
	return growth, err
}
