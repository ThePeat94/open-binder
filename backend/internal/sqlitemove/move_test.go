package sqlitemove

import (
	"bytes"
	"compress/gzip"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
)

const newest = 12

// newFile makes a file as the app wrote it when its schema had this version, with two printings and what fits in.
func newFile(t *testing.T, version int) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "cards.db")
	file := openFile(t, path)
	files, err := fs.Glob(schema, "schema/*.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := applySchema(t.Context(), file, files[:version]); err != nil {
		t.Fatal(err)
	}
	run(t, file, fmt.Sprintf("PRAGMA user_version = %d", version))
	addCard := func(id, number, finishes, preference string, price any) {
		run(t, file, `INSERT INTO cards (id, oracle_id, name, search_name, is_extra, set_code, set_name, collector_number,
				released_at, rarity, mana_cost, cmc, type_line, oracle_text, colors, color_identity, finishes, legalities, eur,
				preference)
			VALUES (?, 'bolt', 'Lightning Bolt', 'lightning bolt', 0, 'plst', 'The List', ?, '2020-09-26', 'uncommon', '{R}', 1,
				'Instant', 'Deals 3 damage.', 8, 8, ?, '{"modern":"legal"}', ?, ?)`, id, number, finishes, price, preference)
	}
	addCard("first", "M11-149", "foil,nonfoil", "1112020-09-26first", 0.89)
	addCard("second", "2020-3", "glossy,etched", "0002020-09-26second", nil)
	run(t, file, "UPDATE cards SET released_at = '2020-01-01' WHERE id = 'second'")
	run(t, file, "INSERT INTO meta VALUES ('cards_updated_at', '2026-12-24T10:06:34.522+00:00')")
	if version >= 2 {
		run(t, file, "INSERT INTO collections (id, name) VALUES (3, 'Binder'), (7, 'Box')")
		run(t, file, `INSERT INTO entries (id, collection_id, card_id, finish, language, condition, quantity, added_at)
			VALUES (5, 3, 'first', 'foil', 'de', 'NM', 4, '2026-12-23T18:30:00.123Z')`)
		run(t, file, "INSERT INTO tags (id, name) VALUES (2, 'For sale')")
		run(t, file, "INSERT INTO card_tags VALUES ('bolt', 2)")
	}
	if version >= 3 {
		run(t, file, "INSERT INTO price_days VALUES (20811, 'scryfall')")
		run(t, file, "INSERT INTO price_history VALUES ('first', x'0102ff', NULL, x'00')")
	}
	if version >= 4 {
		run(t, file, "INSERT INTO decks (id, name, format, built, updated_at) VALUES (9, 'Burn', 'modern', 1, '2026-12-24T08:00:00.000Z')")
		run(t, file, "INSERT INTO deck_cards VALUES (9, 'main', 'first', 4), (9, 'side', 'second', 2)")
	}
	if version >= 5 {
		run(t, file, "UPDATE cards SET illustration_id = 'art', look = 'old', image_thumb = 'https://example.com/thumb'")
		run(t, file, "INSERT INTO artwork_hashes VALUES ('art', 'old', x'0011223344')")
	}
	if version >= 6 {
		run(t, file, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
			VALUES (0, 'second', 'etched', 'en', 'LP', 1)`)
	}
	return path
}

func openFile(t *testing.T, path string) *sql.DB {
	t.Helper()
	file, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	file.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = file.Close() })
	return file
}

func run(t *testing.T, file *sql.DB, statement string, args ...any) {
	t.Helper()
	if _, err := file.ExecContext(t.Context(), statement, args...); err != nil {
		t.Fatalf("%s: %v", statement, err)
	}
}

func moveFile(t *testing.T, db store.DB, path string, replace bool) (Moved, error) {
	t.Helper()
	folder := t.TempDir()
	moved, err := Move(t.Context(), db, path, Options{Folder: folder, Replace: replace})
	if left, _ := os.ReadDir(folder); len(left) > 0 {
		t.Errorf("the copy of the file is still there: %v", left)
	}
	return moved, err
}

func ask[T any](t *testing.T, db store.DB, question string, args ...any) T {
	t.Helper()
	var answer T
	if err := db.QueryRow(t.Context(), question, args...).Scan(&answer); err != nil {
		t.Fatalf("%s: %v", question, err)
	}
	return answer
}

func TestMoveFromEveryVersion(t *testing.T) {
	for version := 1; version <= newest; version++ {
		t.Run(fmt.Sprint(version), func(t *testing.T) {
			t.Parallel()
			path := newFile(t, version)
			before, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			db := storetest.New(t)

			moved, err := moveFile(t, db, path, false)

			if err != nil {
				t.Fatal(err)
			}
			want := Moved{}
			if version >= 2 {
				want.Cards, want.Collections = 4, 2
			}
			if version >= 4 {
				want.Decks = 1
			}
			if version >= 6 {
				want.Cards++
			}
			if moved != want {
				t.Errorf("moved %+v, want %+v", moved, want)
			}
			if name := ask[string](t, db, "SELECT name FROM collections WHERE id = 0"); name != "Unsorted" {
				t.Errorf("unsorted cards are in %q", name)
			}
			incomplete, err := store.GetMeta(t.Context(), db, "cards_incomplete")
			if err != nil {
				t.Fatal(err)
			}
			if (incomplete != "") != (version < 11) {
				t.Errorf("cards_incomplete is %q", incomplete)
			}
			if after, _ := os.ReadFile(path); !bytes.Equal(before, after) {
				t.Error("the file has changed")
			}
		})
	}
}

func TestMoveKeepsEverything(t *testing.T) {
	path := newFile(t, newest)
	file := openFile(t, path)
	run(t, file, `UPDATE decks SET labels = '["Budget","Für Anna"]', note = 'Fast', cover_card_id = 'first', pinned = 1`)
	run(t, file, "UPDATE collections SET note = 'Shelf' || char(0), color = 'pink', cover_card_id = 'second' WHERE id = 3")
	run(t, file, "INSERT INTO decks (id, name) VALUES (4, 'Idea')")
	run(t, file, "INSERT INTO sets VALUES ('plst', 'The List', NULL, 'plst')")
	run(t, file, "INSERT INTO local_names VALUES ('first', 'de', 'Blitzschlag', '2026-12-28 09:15:00'), ('first', 'ja', NULL, '2026-12-28 09:16:00')")
	db := storetest.New(t)
	if _, err := moveFile(t, db, path, false); err != nil {
		t.Fatal(err)
	}

	stored, err := cards.Read(t.Context(), db, "ORDER BY id")
	if err != nil {
		t.Fatal(err)
	}
	first, second := stored[0], stored[1]
	if !slices.Equal(first.Finishes, []string{"nonfoil", "foil"}) || !slices.Equal(second.Finishes, []string{"etched"}) {
		t.Errorf("finishes are %v and %v", first.Finishes, second.Finishes)
	}
	if first.Number != 149 || second.Number != 2020 {
		t.Errorf("numbers are %d and %d", first.Number, second.Number)
	}
	if first.SetDay != "2020-01-01" || second.SetDay != "2020-01-01" {
		t.Errorf("days of the set are %s and %s", first.SetDay, second.SetDay)
	}
	if !first.HasImage || !first.IsEnglish || !first.IsPlain || second.HasImage || second.IsEnglish || second.IsPlain {
		t.Errorf("preferences are wrong: %+v, %+v", first, second)
	}
	if first.Legalities["modern"] != "legal" || first.IllustrationID != "art" || first.Look != "old" {
		t.Errorf("first card is %+v", first)
	}
	if price := ask[float64](t, db, "SELECT price FROM cards WHERE id = 'first'"); price != 0.89 {
		t.Errorf("price is %v", price)
	}

	for question, want := range map[string]string{
		"SELECT note || color || cover_card_id FROM collections WHERE id = 3":                                             "Shelfpinksecond",
		"SELECT finish || language || condition || quantity || collection_id FROM entries WHERE id = 5":                   "foildeNM43",
		"SELECT name || format || built || note || pinned || archived || cover_card_id FROM decks WHERE id = 9":           "BurnmoderntrueFasttruefalsefirst",
		"SELECT array_to_string(labels, '+') FROM decks WHERE id = 9":                                                     "Budget+Für Anna",
		"SELECT coalesce(format, 'none') || cardinality(labels) FROM decks WHERE id = 4":                                  "none0",
		"SELECT string_agg(section || card_id || quantity, ' ' ORDER BY section) FROM deck_cards":                         "mainfirst4 sidesecond2",
		"SELECT name || card_tags.oracle_id FROM card_tags JOIN tags ON tags.id = tag_id":                                 "For salebolt",
		"SELECT name || release_code || coalesce(released_at, '') FROM sets":                                              "The Listplst",
		"SELECT string_agg(coalesce(name, '?'), ' ' ORDER BY language) FROM local_names":                                  "Blitzschlag ?",
		"SELECT encode(nonfoil, 'hex') || coalesce(encode(foil, 'hex'), '-') || encode(etched, 'hex') FROM price_history": "0102ff-00",
		"SELECT day || source FROM price_days":                                                                            "20811scryfall",
		"SELECT encode(hash, 'hex') FROM artwork_hashes WHERE illustration_id = 'art' AND look = 'old'":                   "0011223344",
		"SELECT value FROM meta WHERE key = 'cards_updated_at'":                                                           "2026-12-24T10:06:34.522+00:00",
	} {
		if answer := ask[string](t, db, question); answer != want {
			t.Errorf("%s: %q, want %q", question, answer, want)
		}
	}
	for question, want := range map[string]time.Time{
		"SELECT added_at FROM entries WHERE id = 5":                time.Date(2026, 12, 23, 18, 30, 0, 123e6, time.UTC),
		"SELECT updated_at FROM decks WHERE id = 9":                time.Date(2026, 12, 24, 8, 0, 0, 0, time.UTC),
		"SELECT checked_at FROM local_names WHERE language = 'de'": time.Date(2026, 12, 28, 9, 15, 0, 0, time.UTC),
	} {
		if answer := ask[time.Time](t, db, question); !answer.Equal(want) {
			t.Errorf("%s: %s, want %s", question, answer, want)
		}
	}
	for question, want := range map[string]int{
		"INSERT INTO collections (name) VALUES ('New') RETURNING id": 8,
		"INSERT INTO tags (name) VALUES ('New') RETURNING id":        3,
		"INSERT INTO decks (name) VALUES ('New') RETURNING id":       10,
	} {
		if id := ask[int](t, db, question); id != want {
			t.Errorf("%s: %d, want %d", question, id, want)
		}
	}
}

func TestMoveCountsCardsFromTheirDate(t *testing.T) {
	db := storetest.New(t)
	for _, replace := range []bool{false, true} {
		path := newFile(t, newest)
		run(t, openFile(t, path), "UPDATE entries SET added_at = '2026-12-20T00:30:00.000Z' WHERE card_id = 'second'")
		if _, err := moveFile(t, db, path, replace); err != nil {
			t.Fatal(err)
		}
		answer := ask[string](t, db, `
			SELECT string_agg(collection_id || ' ' || day || ' ' || change, ', ' ORDER BY day) FROM collection_days`)
		if answer != "0 2026-12-20 1, 3 2026-12-23 4" {
			t.Errorf("cards were added on %s", answer)
		}
	}
}

func TestMoveMarksCardsWithoutIllustration(t *testing.T) {
	for _, test := range []struct {
		card string
		want string
	}{
		{"unused", "yes"},
		{"first", ""},
	} {
		path := newFile(t, newest)
		file := openFile(t, path)
		if test.card == "unused" {
			run(t, file, `CREATE TEMP TABLE copy AS SELECT * FROM cards WHERE id = 'first'`)
			run(t, file, `UPDATE copy SET id = 'unused'`)
			run(t, file, `INSERT INTO cards SELECT * FROM copy`)
		}
		run(t, file, "UPDATE cards SET illustration_id = NULL, look = NULL WHERE id = ?", test.card)
		db := storetest.New(t)
		if _, err := moveFile(t, db, path, false); err != nil {
			t.Fatal(err)
		}
		if incomplete, _ := store.GetMeta(t.Context(), db, "cards_incomplete"); incomplete != test.want {
			t.Errorf("%s: cards_incomplete is %q, want %q", test.card, incomplete, test.want)
		}
		if own := ask[string](t, db, "SELECT illustration_id || ' ' || look FROM cards WHERE id = $1", test.card); own != test.card+" modern" {
			t.Errorf("%s has the illustration %q", test.card, own)
		}
	}
}

func TestMoveIntoUsedDatabase(t *testing.T) {
	path := newFile(t, newest)
	db := storetest.New(t)
	if _, err := moveFile(t, db, path, false); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(t.Context(), "INSERT INTO collections (name) VALUES ('Newer')"); err != nil {
		t.Fatal(err)
	}

	if _, err := moveFile(t, db, path, false); !errors.Is(err, ErrNotEmpty) {
		t.Errorf("error is %v", err)
	}
	if count := ask[int](t, db, "SELECT count(*) FROM collections"); count != 4 {
		t.Errorf("%d collections, want 4", count)
	}

	if _, err := moveFile(t, db, path, true); err != nil {
		t.Fatal(err)
	}
	if count := ask[int](t, db, "SELECT count(*) FROM collections"); count != 3 {
		t.Errorf("%d collections after replacing them, want 3", count)
	}
}

func TestMoveRefusesOtherFiles(t *testing.T) {
	folder := t.TempDir()
	write := func(name string, content []byte) string {
		path := filepath.Join(folder, name)
		if err := os.WriteFile(path, content, 0o600); err != nil {
			t.Fatal(err)
		}
		return path
	}
	whole, err := os.ReadFile(newFile(t, newest))
	if err != nil {
		t.Fatal(err)
	}
	newer := newFile(t, newest)
	run(t, openFile(t, newer), "PRAGMA user_version = 13")
	broken := newFile(t, newest)
	run(t, openFile(t, broken), "UPDATE entries SET added_at = 'yesterday'")

	db := storetest.New(t)
	if _, err := moveFile(t, db, newFile(t, newest), false); err != nil {
		t.Fatal(err)
	}
	for name, path := range map[string]string{
		"missing":   filepath.Join(folder, "missing.db"),
		"empty":     write("empty.db", nil),
		"text":      write("text.db", []byte(strings.Repeat("Lightning Bolt\n", 1000))),
		"cut off":   write("half.db", whole[:len(whole)/2]),
		"newer":     newer,
		"bad value": broken,
	} {
		if _, err := moveFile(t, db, path, true); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
	if count := ask[int](t, db, "SELECT sum(quantity) FROM entries"); count != 5 {
		t.Errorf("%d cards are left, want 5", count)
	}
}

func TestMovePackedFile(t *testing.T) {
	path := newFile(t, newest)
	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var packed bytes.Buffer
	writer := gzip.NewWriter(&packed)
	_, _ = writer.Write(content)
	_ = writer.Close()
	if err := os.WriteFile(path+".gz", packed.Bytes(), 0o600); err != nil {
		t.Fatal(err)
	}
	moved, err := moveFile(t, storetest.New(t), path+".gz", false)
	if err != nil || moved.Cards != 5 {
		t.Errorf("moved %+v, %v", moved, err)
	}
}

// The app can be stopped while it writes. SQLite then goes back to what it has kept in the journal.
func TestMoveDropsUnfinishedChange(t *testing.T) {
	path := newFile(t, newest)
	stopped := filepath.Join(t.TempDir(), "cards.db")
	file := openFile(t, path)
	run(t, file, "PRAGMA synchronous = OFF")
	change, err := file.BeginTx(t.Context(), nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := change.ExecContext(t.Context(), "UPDATE entries SET quantity = 99"); err != nil {
		t.Fatal(err)
	}
	copyWhole(t, path+"-journal", stopped+"-journal")
	if err := change.Commit(); err != nil {
		t.Fatal(err)
	}
	copyWhole(t, path, stopped)

	moved, err := moveFile(t, storetest.New(t), stopped, false)

	if err != nil || moved.Cards != 5 {
		t.Errorf("moved %+v, %v", moved, err)
	}
	if _, err := os.Stat(stopped + "-journal"); err != nil {
		t.Errorf("the journal beside the file has changed: %v", err)
	}
}

func copyWhole(t *testing.T, from, to string) {
	t.Helper()
	source, err := os.Open(from)
	if err != nil {
		t.Fatal(err)
	}
	defer source.Close()
	target, err := os.Create(to)
	if err != nil {
		t.Fatal(err)
	}
	defer target.Close()
	if _, err := io.Copy(target, source); err != nil {
		t.Fatal(err)
	}
}
