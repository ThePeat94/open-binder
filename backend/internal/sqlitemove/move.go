// Package sqlitemove brings the SQLite file, in which the app kept everything before, into PostgreSQL.
package sqlitemove

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

var ErrNotEmpty = errors.New("the database already has collections or decks")

type Options struct {
	// Folder is where the copy of the file is kept meanwhile.
	Folder string
	// Replace drops the collections and decks that are already in the database.
	Replace bool
}

type Moved struct{ Cards, Collections, Decks int }

// Move only reads the file. Path "-" is the standard input. The database changes completely or not at all.
func Move(ctx context.Context, db store.DB, path string, options Options) (Moved, error) {
	if err := os.MkdirAll(options.Folder, 0o700); err != nil {
		return Moved{}, err
	}
	folder, err := os.MkdirTemp(options.Folder, "move-")
	if err != nil {
		return Moved{}, err
	}
	defer os.RemoveAll(folder)
	file, err := openCopy(ctx, path, folder)
	if err != nil {
		return Moved{}, fmt.Errorf("read %s: %w", path, err)
	}
	defer file.Close()

	var moved Moved
	err = store.Change(ctx, db, func(tx pgx.Tx) error {
		if err := makeRoom(ctx, tx, options.Replace); err != nil {
			return err
		}
		for _, table := range tables {
			if err := table.copyTo(ctx, tx, file); err != nil {
				return fmt.Errorf("move %s: %w", table.name, err)
			}
		}
		if err := continueNumbers(ctx, tx); err != nil {
			return err
		}
		if err := fillDays(ctx, tx); err != nil {
			return err
		}
		if err := compare(ctx, tx, file); err != nil {
			return err
		}
		return tx.QueryRow(ctx, `
			SELECT (SELECT coalesce(sum(quantity), 0) FROM entries), (SELECT count(*) FROM collections WHERE id <> 0),
				(SELECT count(*) FROM decks)`).Scan(&moved.Cards, &moved.Collections, &moved.Decks)
	})
	if err != nil {
		return Moved{}, err
	}
	// PostgreSQL also does this by itself, but searches would be slow until then.
	_, _ = db.Exec(ctx, "VACUUM (ANALYZE, PARALLEL 0) "+tableNames())
	return moved, nil
}

func tableNames() string {
	names := make([]string, len(tables))
	for index, table := range tables {
		names[index] = table.name
	}
	return strings.Join(names, ", ")
}

func makeRoom(ctx context.Context, tx pgx.Tx, replace bool) error {
	if !replace {
		var used bool
		const sql = "SELECT EXISTS (SELECT 1 FROM entries) OR EXISTS (SELECT 1 FROM decks)"
		if err := tx.QueryRow(ctx, sql).Scan(&used); err != nil {
			return err
		}
		if used {
			return ErrNotEmpty
		}
	}
	_, err := tx.Exec(ctx, "TRUNCATE "+tableNames())
	return err
}

// continueNumbers lets new rows start behind the moved ones.
func continueNumbers(ctx context.Context, tx pgx.Tx) error {
	for _, name := range []string{"collections", "entries", "tags", "decks"} {
		sql := fmt.Sprintf(
			"SELECT setval(pg_get_serial_sequence('%[1]s', 'id'), coalesce(max(id), 0) + 1, false) FROM %[1]s", name)
		if _, err := tx.Exec(ctx, sql); err != nil {
			return err
		}
	}
	return nil
}

// fillDays lets the cards count from the day they were added. The database has counted them on today.
func fillDays(ctx context.Context, tx pgx.Tx) error {
	if _, err := tx.Exec(ctx, "DELETE FROM collection_days"); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO collection_days (collection_id, day, change)
		SELECT collection_id, (added_at AT TIME ZONE 'UTC')::date, sum(quantity) FROM entries GROUP BY 1, 2`)
	return err
}

// compare asks both databases the same questions.
func compare(ctx context.Context, tx pgx.Tx, file *sql.DB) error {
	questions := []string{
		"SELECT coalesce(sum(quantity), 0) FROM entries",
		"SELECT coalesce(sum(quantity), 0) FROM deck_cards",
		"SELECT coalesce(sum(length(hash)), 0) FROM artwork_hashes",
		`SELECT coalesce(sum(coalesce(length(nonfoil), 0) + coalesce(length(foil), 0) + coalesce(length(etched), 0)), 0)
			FROM price_history`,
	}
	for _, table := range tables {
		questions = append(questions, "SELECT count(*) FROM "+table.name)
	}
	for _, question := range questions {
		var before, after int64
		if err := file.QueryRowContext(ctx, question).Scan(&before); err != nil {
			return err
		}
		if err := tx.QueryRow(ctx, question).Scan(&after); err != nil {
			return err
		}
		if before != after {
			return fmt.Errorf("%d instead of %d for: %s", after, before, question)
		}
	}
	return nil
}
