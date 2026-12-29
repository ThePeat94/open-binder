package sqlitemove

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/jackc/pgx/v5"
)

type table struct {
	name    string
	columns []string
	// from is set when one table is not enough.
	from string
	// selected holds the SQL for columns that the file does not have like this.
	selected map[string]string
	convert  map[string]func(value any) (any, error)
}

// tables are in an order in which every row finds the rows it refers to.
var tables = []table{
	{
		name: "cards", columns: cards.ColumnNames, from: "cards JOIN set_days USING (set_code)",
		selected: map[string]string{
			"number":          "collector_number",
			"has_image":       "substr(preference, 1, 1) = '1'",
			"is_english":      "substr(preference, 2, 1) = '1'",
			"is_plain":        "substr(preference, 3, 1) = '1'",
			"illustration_id": "coalesce(illustration_id, id)",
			"look":            "coalesce(look, 'modern')",
		},
		convert: map[string]func(any) (any, error){
			"number": toNumber, "finishes": toFinishes,
			"is_extra": toBool, "has_image": toBool, "is_english": toBool, "is_plain": toBool,
		},
	},
	{name: "sets", columns: []string{"code", "name", "released_at", "release_code"}},
	{
		name: "local_names", columns: []string{"card_id", "language", "name", "checked_at"},
		convert: map[string]func(any) (any, error){"checked_at": toTime},
	},
	{name: "artwork_hashes", columns: []string{"illustration_id", "look", "hash"}},
	{name: "price_days", columns: []string{"day", "source"}},
	{name: "price_history", columns: []string{"card_id", "nonfoil", "foil", "etched"}},
	{name: "meta", columns: []string{"key", "value"}},
	{
		name: "collections", columns: []string{"id", "name", "color", "note", "pinned", "cover_card_id"},
		convert: map[string]func(any) (any, error){"pinned": toBool},
	},
	{
		name: "entries",
		columns: []string{
			"id", "collection_id", "card_id", "finish", "language", "condition", "quantity", "added_at",
		},
		convert: map[string]func(any) (any, error){"added_at": toTime},
	},
	{name: "tags", columns: []string{"id", "name"}},
	{name: "card_tags", columns: []string{"oracle_id", "tag_id"}},
	{
		name: "decks",
		columns: []string{
			"id", "name", "format", "built", "note", "labels", "pinned", "archived", "cover_card_id", "updated_at",
		},
		convert: map[string]func(any) (any, error){
			"built": toBool, "labels": toLabels, "pinned": toBool, "archived": toBool, "updated_at": toTime,
		},
	},
	{name: "deck_cards", columns: []string{"deck_id", "section", "card_id", "quantity"}},
}

// copyTo reads one row at a time, because all prices together would take a lot of memory.
func (t table) copyTo(ctx context.Context, tx pgx.Tx, file *sql.DB) error {
	expressions := make([]string, len(t.columns))
	for index, column := range t.columns {
		expressions[index] = column
		if selected, ok := t.selected[column]; ok {
			expressions[index] = selected
		}
	}
	from := t.from
	if from == "" {
		from = t.name
	}
	rows, err := file.QueryContext(ctx, "SELECT "+strings.Join(expressions, ", ")+" FROM "+from)
	if err != nil {
		return err
	}
	defer rows.Close()
	_, err = tx.CopyFrom(ctx, pgx.Identifier{t.name}, t.columns, pgx.CopyFromFunc(func() ([]any, error) {
		if !rows.Next() {
			return nil, rows.Err()
		}
		return t.read(rows)
	}))
	return err
}

func (t table) read(rows *sql.Rows) ([]any, error) {
	values := make([]any, len(t.columns))
	targets := make([]any, len(t.columns))
	for index := range values {
		targets[index] = &values[index]
	}
	if err := rows.Scan(targets...); err != nil {
		return nil, err
	}
	for index, column := range t.columns {
		if text, ok := values[index].(string); ok {
			// PostgreSQL refuses this character, which files from other apps can bring along.
			values[index] = strings.ReplaceAll(text, "\x00", "")
		}
		if convert, ok := t.convert[column]; ok {
			converted, err := convert(values[index])
			if err != nil {
				return nil, fmt.Errorf("%s: %w", column, err)
			}
			values[index] = converted
		}
	}
	return values, nil
}

func toBool(value any) (any, error) {
	number, ok := value.(int64)
	if !ok {
		return nil, fmt.Errorf("%v is not yes or no", value)
	}
	return number != 0, nil
}

func toNumber(value any) (any, error) {
	text, _ := value.(string)
	return cards.NumberOf(text), nil
}

func toFinishes(value any) (any, error) {
	text, _ := value.(string)
	return cards.ToFinishes(strings.Split(text, ",")), nil
}

func toLabels(value any) (any, error) {
	text, _ := value.(string)
	labels := []string{}
	err := json.Unmarshal([]byte(text), &labels)
	return labels, err
}

func toTime(value any) (any, error) {
	text, _ := value.(string)
	if moment, err := time.Parse(time.RFC3339, text); err == nil {
		return moment, nil
	}
	return time.Parse(time.DateTime, text)
}
