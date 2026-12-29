package collections

import (
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
)

var (
	// EntrySorts are the orders for lists of entries.
	EntrySorts = slices.Sorted(maps.Keys(entryOrders))

	// typePriority decides about cards with several types, and typeOrder about the order of the groups.
	typePriority = []string{
		"land", "creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment",
	}
	typeOrder = []string{
		"creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment", "land", "other",
	}
	// colorOrder is the one of collectors. Lands with a color belong to the color.
	colorOrder  = append(slices.Clone(cards.Colors), "multi", "colorless", "land")
	rarityOrder = []string{"bonus", "special", "common", "uncommon", "rare", "mythic"}
)

// entryOrder may split the list into groups, for example one for every color.
type entryOrder struct {
	column string
	group  string
}

var entryOrders = map[string]entryOrder{
	"added":    {"entries.added_at", "NULL"},
	"name":     {"cards.search_name", "NULL"},
	"price":    {entryPrice, "NULL"},
	"quantity": {"entries.quantity", "NULL"},
	"released": {"cards.released_at", "NULL"},
	"color":    {placeIn(colorOrder, colorGroup()), colorGroup()},
	"type":     {placeIn(typeOrder, typeGroup()), typeGroup()},
	"cmc":      {"cards.cmc", manaValueGroup},
	"rarity":   {placeIn(rarityOrder, "cards.rarity"), "cards.rarity"},
	"set":      {"cards.set_day", "cards.set_code"},
}

// manaValueGroup is for example 2.0 or 0.5.
const manaValueGroup = `CASE WHEN cards.cmc = trunc(cards.cmc) THEN cards.cmc::bigint || '.0'
	ELSE cards.cmc::text END`

func (o entryOrder) by(desc bool) string {
	order := o.column + " ASC NULLS LAST, "
	if desc {
		order = o.column + " DESC NULLS LAST, "
	}
	if o.column == "cards.set_day" {
		return order + cards.NumberOrder(false)
	}
	return order + "cards.search_name"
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

// typeGroup only looks at the front of a card.
func typeGroup() string {
	const front = "' ' || lower(split_part(cards.type_line, ' // ', 1)) || ' '"
	var types strings.Builder
	for _, name := range typePriority {
		fmt.Fprintf(&types, "WHEN %s LIKE '%% %s %%' THEN '%s' ", front, name, name)
	}
	return "CASE " + types.String() + "ELSE 'other' END"
}
