package store_test

import (
	"database/sql"
	"os"
	"testing"

	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

// openOld creates a database as it was after the first migrations, and answers its address too.
func openOld(t *testing.T, version int64) (*sql.DB, string) {
	t.Helper()
	address := storetest.NewURL(t)
	config, err := pgx.ParseConfig(address)
	if err != nil {
		t.Fatal(err)
	}
	db := stdlib.OpenDB(*config)
	t.Cleanup(func() { _ = db.Close() })
	provider, err := goose.NewProvider(goose.DialectPostgres, db, os.DirFS("migrations"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := provider.UpTo(t.Context(), version); err != nil {
		t.Fatal(err)
	}
	return db, address
}

func TestCardsFromBeforeCountFromTheirDate(t *testing.T) {
	db, address := openOld(t, 1)
	// Bringing back an old backup only replaces the tables that are in it.
	if _, err := db.ExecContext(t.Context(), `
		CREATE TABLE collection_days ();
		CREATE TABLE piles ();
		CREATE FUNCTION count_cards() RETURNS integer LANGUAGE sql RETURN 1;
		INSERT INTO cards (id, oracle_id, name, search_name, search_flavor, is_extra, set_code, set_name, collector_number,
		  number, released_at, set_day, rarity, mana_cost, cmc, type_line, oracle_text, colors, color_identity, finishes,
		  legalities, illustration_id, look, has_image, is_english, is_plain)
		VALUES ('bolt', '', '', '', '', false, '', '', '', 1, '', '', '', '', 1, '', '', 0, 0, '{}', '{}', '', '', true, true,
		  true);
		INSERT INTO collections (name) VALUES ('Box');
		INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity, added_at) VALUES
		  (0, 'bolt', 'nonfoil', 'en', 'near_mint', 2, '2026-12-20 23:30Z'),
		  (0, 'bolt', 'foil', 'en', 'near_mint', 1, '2026-12-20 01:00Z'),
		  (1, 'bolt', 'foil', 'en', 'near_mint', 4, '2026-12-21 00:10Z')`); err != nil {
		t.Fatal(err)
	}
	pool, err := store.Open(t.Context(), address)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	var days string
	if err := pool.QueryRow(t.Context(), `
		SELECT string_agg(collection_id || ' ' || day || ' ' || change, ', ' ORDER BY day) FROM collection_days`,
	).Scan(&days); err != nil {
		t.Fatal(err)
	}
	if want := "0 2026-12-20 3, 1 2026-12-21 4"; days != want {
		t.Errorf("got %s, want %s", days, want)
	}
}

func TestBindersFollowTheNewUsualOrder(t *testing.T) {
	db, address := openOld(t, 3)
	const usual = `[{"by":"color","desc":false},{"by":"cmc","desc":false},{"by":"name","desc":false}]`
	if _, err := db.ExecContext(t.Context(), `INSERT INTO binders (collection_id, settings) VALUES
		(1, '{"columns":4,"rows":3,"order":`+usual+`,"newPages":true,"eachCopy":false}'),
		(2, '{"columns":3,"rows":3,"order":[{"by":"price","desc":true}],"newPages":false,"eachCopy":true}')`); err != nil {
		t.Fatal(err)
	}
	pool, err := store.Open(t.Context(), address)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	var settings string
	if err := pool.QueryRow(t.Context(), `
		SELECT string_agg(concat_ws(' ', settings -> 'columns', settings -> 'gaps', settings #> '{order,0,by}',
		  settings #> '{order,1,by}'), ', ' ORDER BY collection_id) FROM binders`,
	).Scan(&settings); err != nil {
		t.Fatal(err)
	}
	if want := `4 true "set" "number", 3 true "price"`; settings != want {
		t.Errorf("got %s, want %s", settings, want)
	}
}

func TestCardsFromBeforeGetTheTextForTheSearch(t *testing.T) {
	db, address := openOld(t, 6)
	if _, err := db.ExecContext(t.Context(), `
		INSERT INTO cards (id, oracle_id, name, search_name, search_flavor, is_extra, set_code, set_name, collector_number,
		  number, released_at, set_day, rarity, mana_cost, cmc, type_line, oracle_text, power, colors, color_identity,
		  finishes, legalities, illustration_id, look, has_image, is_english, is_plain)
		VALUES ('goyf', '', 'Goyf', '', '', false, '', '', '', 1, '', '', '', '', 1, '', 'Goyf grows. (Really.)', '1+*', 0, 0,
		  '{}', '{}', '', '', true, true, true)`); err != nil {
		t.Fatal(err)
	}
	pool, err := store.Open(t.Context(), address)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	var text string
	var power float64
	if err := pool.QueryRow(t.Context(), "SELECT rules_text, power_value FROM cards").Scan(&text, &power); err != nil {
		t.Fatal(err)
	}
	if text != "Goyf grows.\n~ grows." || power != 1 {
		t.Errorf("got %q and %v", text, power)
	}
}
