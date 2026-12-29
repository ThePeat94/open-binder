package cards

import (
	"context"
	"errors"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type ScryfallSet struct {
	Code          string  `json:"code"`
	Name          string  `json:"name"`
	ReleasedAt    *string `json:"released_at,omitempty"`
	ParentSetCode string  `json:"parent_set_code,omitempty"`
}

// SaveSets replaces the list of all sets.
func SaveSets(ctx context.Context, db store.DB, sets []ScryfallSet) error {
	byCode := make(map[string]ScryfallSet, len(sets))
	for _, set := range sets {
		byCode[set.Code] = set
	}
	rows := make([][]any, 0, len(sets))
	for _, set := range sets {
		release, err := releaseOf(set, byCode)
		if err != nil {
			return err
		}
		rows = append(rows, []any{set.Code, set.Name, set.ReleasedAt, release})
	}
	return pgx.BeginFunc(ctx, db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "DELETE FROM sets"); err != nil {
			return err
		}
		columns := []string{"code", "name", "released_at", "release_code"}
		_, err := tx.CopyFrom(ctx, pgx.Identifier{"sets"}, columns, pgx.CopyFromRows(rows))
		return err
	})
}

// releaseOf follows the parents, because Commander decks, promos and tokens name the set they belong to as their
// parent. The topmost one stands for the release.
func releaseOf(set ScryfallSet, byCode map[string]ScryfallSet) (string, error) {
	for range byCode {
		parent, ok := byCode[set.ParentSetCode]
		if !ok {
			return set.Code, nil
		}
		set = parent
	}
	return "", errors.New("some sets are parents of each other")
}

func hasSets(ctx context.Context, db store.DB) (bool, error) {
	var has bool
	err := db.QueryRow(ctx, "SELECT EXISTS (SELECT FROM sets)").Scan(&has)
	return has, err
}
