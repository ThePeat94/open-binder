package cards

import (
	"context"
	"maps"
	"slices"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type Set struct {
	Code       string `json:"code"`
	Name       string `json:"name"`
	ReleasedAt string `json:"releasedAt"`
	// Release is the main set that came out together with this one. It can be this set or one without printed cards.
	Release Release `json:"release"`
	Cards   int     `json:"cards"`
	Owned   int     `json:"owned"`
	// Cover is the most valuable card that is owned from this set.
	Cover *Cover `json:"cover"`
}

type Release struct {
	Code       string `json:"code"`
	Name       string `json:"name"`
	ReleasedAt string `json:"releasedAt"`
}

// ListSets keeps the sets of a release together, the main set first and then the largest.
func ListSets(ctx context.Context, db store.DB) ([]Set, error) {
	covers, err := readSetCovers(ctx, db)
	if err != nil {
		return nil, err
	}
	rows, err := db.Query(ctx, `
		WITH printed AS (
		  SELECT set_code AS code, max(set_name) AS name, min(released_at) AS released_at, count(*) AS cards,
		    count(owned_prints.card_id) AS owned
		  FROM cards LEFT JOIN owned_prints ON owned_prints.card_id = cards.id
		  GROUP BY set_code
		)
		SELECT printed.code, printed.name, printed.released_at, cards, owned,
		  coalesce(releases.code, printed.code) AS release_code,
		  coalesce(releases.name, printed.name) AS release_name,
		  coalesce(releases.released_at, printed.released_at) AS release_day
		FROM printed LEFT JOIN sets USING (code) LEFT JOIN sets AS releases ON releases.code = sets.release_code
		ORDER BY release_day DESC, release_name, release_code,
		  printed.code <> coalesce(releases.code, printed.code), cards DESC, printed.code`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Set, error) {
		var set Set
		err := row.Scan(&set.Code, &set.Name, &set.ReleasedAt, &set.Cards, &set.Owned,
			&set.Release.Code, &set.Release.Name, &set.Release.ReleasedAt)
		set.Cover = covers[set.Code]
		return set, err
	})
}

func readSetCovers(ctx context.Context, db store.DB) (map[string]*Cover, error) {
	rows, err := db.Query(ctx, `
		SELECT DISTINCT ON (set_code) set_code, id
		FROM owned_prints JOIN cards ON cards.id = card_id
		ORDER BY set_code, price DESC NULLS LAST, id`)
	if err != nil {
		return nil, err
	}
	var code, id string
	cardIDs := map[string]string{}
	if _, err := pgx.ForEachRow(rows, []any{&code, &id}, func() error {
		cardIDs[code] = id
		return nil
	}); err != nil {
		return nil, err
	}
	found, err := ReadCovers(ctx, db, slices.Collect(maps.Values(cardIDs)))
	if err != nil {
		return nil, err
	}
	covers := make(map[string]*Cover, len(cardIDs))
	for code, id := range cardIDs {
		covers[code] = found[id]
	}
	return covers, nil
}
