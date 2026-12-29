package sqlitemove

import (
	"bufio"
	"compress/gzip"
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

//go:embed schema/*.sql
var schema embed.FS

// addMark makes the app load the cards again when they are from before the scanner existed.
const addMark = `
	INSERT OR IGNORE INTO meta SELECT 'cards_incomplete', 'yes' WHERE EXISTS (
		SELECT 1 FROM cards WHERE illustration_id IS NULL AND id NOT IN (
			SELECT card_id FROM entries UNION SELECT card_id FROM deck_cards
			UNION SELECT cover_card_id FROM collections WHERE cover_card_id IS NOT NULL
			UNION SELECT cover_card_id FROM decks WHERE cover_card_id IS NOT NULL
		)
	)`

// openCopy copies the file into the folder and brings the copy up to the newest schema.
func openCopy(ctx context.Context, path, folder string) (*sql.DB, error) {
	name := filepath.Join(folder, "cards.db")
	if err := copyDatabase(path, name); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", name)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := update(ctx, db); err != nil {
		return nil, errors.Join(err, db.Close())
	}
	return db, nil
}

func update(ctx context.Context, db *sql.DB) error {
	var result string
	if err := db.QueryRowContext(ctx, "PRAGMA quick_check").Scan(&result); err != nil {
		return err
	}
	if result != "ok" {
		return fmt.Errorf("the file is damaged: %s", result)
	}
	files, err := fs.Glob(schema, "schema/*.sql")
	if err != nil {
		return err
	}
	var version int
	if err := db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	if version < 1 || version > len(files) {
		return errors.New("this is not a database of Deck Tracker")
	}
	if err := applySchema(ctx, db, files[version:]); err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, addMark)
	return err
}

func applySchema(ctx context.Context, db *sql.DB, files []string) error {
	for _, file := range files {
		statements, err := schema.ReadFile(file)
		if err != nil {
			return err
		}
		if _, err := db.ExecContext(ctx, string(statements)); err != nil {
			return fmt.Errorf("%s: %w", file, err)
		}
	}
	return nil
}

// copyDatabase leaves the original alone, because finishing an interrupted change would already write to it.
func copyDatabase(path, target string) error {
	if path == "-" {
		return copyTo(target, os.Stdin)
	}
	before, err := os.Stat(path)
	if err != nil {
		return err
	}
	if err := copyFile(path, target); err != nil {
		return err
	}
	if err := copyFile(path+"-journal", target+"-journal"); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	after, err := os.Stat(path)
	if err != nil {
		return err
	}
	if after.Size() != before.Size() || !after.ModTime().Equal(before.ModTime()) {
		return errors.New("the app is still using this file, stop it first")
	}
	return nil
}

func copyFile(path, target string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	return copyTo(target, file)
}

// copyTo also takes packed files.
func copyTo(target string, content io.Reader) error {
	buffered := bufio.NewReader(content)
	content = buffered
	if start, _ := buffered.Peek(2); string(start) == "\x1f\x8b" {
		unpacked, err := gzip.NewReader(buffered)
		if err != nil {
			return err
		}
		content = unpacked
	}
	file, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	_, err = io.Copy(file, content)
	return errors.Join(err, file.Close())
}
