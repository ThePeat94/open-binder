package collections

import (
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/ThePeat94/open-binder/internal/cards"
)

var (
	// EntrySorts are the orders for lists of entries.
	EntrySorts = slices.Sorted(maps.Keys(entryOrders))

	// colorOrder is the one of collectors. Lands with a color belong to the color.
	colorOrder  = append(slices.Clone(cards.Colors), "multi", "colorless", "land")
	rarityOrder = []string{"bonus", "special", "common", "uncommon", "rare", "mythic"}
)

// entryOrder may split the list into groups, for example one for every color.
type entryOrder struct {
	column string
	group  string
	// then is the order of entries that are equal in the column.
	then string
}

const (
	byName   = "cards.search_name"
	byNumber = "cards.set_code, cards.number, length(cards.collector_number), cards.collector_number"

	// The sets of a release stay together as in cards.ListSets, the main set first. The number of cards does not count
	// here, because the places in a real binder have to stay the same when a set grows.
	releaseTables = ` LEFT JOIN sets ON sets.code = cards.set_code
		LEFT JOIN sets AS releases ON releases.code = sets.release_code`
	releaseDay = "coalesce(releases.released_at, cards.set_day)"
	bySet      = "coalesce(releases.code, cards.set_code), releases.code <> cards.set_code, cards.set_code"
)

var entryOrders = map[string]entryOrder{
	"added":    {"entries.added_at", "NULL", byName},
	"name":     {"cards.search_name", "NULL", byName},
	"price":    {entryPrice, "NULL", byName},
	"quantity": {"entries.quantity", "NULL", byName},
	"released": {"cards.released_at", "NULL", byName},
	"color":    {placeIn(colorOrder, colorGroup()), colorGroup(), byName},
	"type":     {placeIn(cards.Types, typeGroup()), typeGroup(), byName},
	"cmc":      {"cards.cmc", manaValueGroup, byName},
	"rarity":   {placeIn(rarityOrder, "cards.rarity"), "cards.rarity", byName},
	"set":      {releaseDay, "cards.set_code", bySet + ", " + byNumber},
	"number":   {"cards.number", "NULL", byNumber},
}

// manaValueGroup is for example 2.0 or 0.5.
const manaValueGroup = `CASE WHEN cards.cmc = trunc(cards.cmc) THEN cards.cmc::bigint || '.0'
	ELSE cards.cmc::text END`

func (o entryOrder) by(desc bool) string { return o.column + direction(desc) + ", " + o.then }

func direction(desc bool) string {
	if desc {
		return " DESC NULLS LAST"
	}
	return " ASC NULLS LAST"
}

func placeIn(groups []string, group string) string {
	return fmt.Sprintf("array_position(ARRAY['%s'], %s)", strings.Join(groups, "', '"), group)
}

func colorGroup() string {
	var single strings.Builder
	for bit, color := range cards.Colors {
		fmt.Fprintf(&single, "WHEN %d THEN '%s' ", 1<<bit, color)
	}
	return fmt.Sprintf(`CASE cards.colors %sWHEN 0 THEN CASE %s WHEN 'land' THEN 'land' ELSE 'colorless' END
		ELSE 'multi' END`, &single, typeGroup())
}

// typeGroup is cards.MainType in SQL.
func typeGroup() string {
	const front = "' ' || lower(split_part(cards.type_line, ' // ', 1)) || ' '"
	var types strings.Builder
	for _, name := range cards.TypePriority {
		fmt.Fprintf(&types, "WHEN %s LIKE '%% %s %%' THEN '%s' ", front, name, name)
	}
	return "CASE " + types.String() + "ELSE 'other' END"
}
