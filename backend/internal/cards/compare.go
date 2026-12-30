package cards

import (
	"cmp"
	"fmt"
	"maps"
	"math/bits"
	"slices"
	"strconv"
	"strings"
	"time"
)

// compareColors looks for the combinations of colors that fit, because there are only 32 of them.
func (c *conditions) compareColors(column string, term Term, usual string) string {
	letters, hasNames := ParseColors(term.Value)
	wanted := ColorMask(strings.Split(letters, ""))
	if wanted == 0 {
		usual = "="
	}
	operator := operatorOf(term, usual)
	fitting := []int{}
	for mask := range 1 << len(Colors) {
		if hasNames && compareMasks(mask, operator, wanted) ||
			!hasNames && hasColorCount(bits.OnesCount(uint(mask)), operator, term.Value) {
			fitting = append(fitting, mask)
		}
	}
	return fmt.Sprintf("(%s = ANY (%s))", column, c.add(fitting))
}

// hasColorCount takes a number, or "m" for all cards with several colors.
func hasColorCount(count int, operator, value string) bool {
	if wanted, err := strconv.Atoi(value); err == nil {
		return holds(count, operator, wanted)
	}
	isOpposite := operator == "!=" || operator == "<"
	return (count > 1) != isOpposite
}

func compareMasks(mask int, operator string, wanted int) bool {
	hasAll, hasOthers := mask&wanted == wanted, mask&^wanted != 0
	switch operator {
	case ">=":
		return hasAll
	case ">":
		return hasAll && hasOthers
	case "<=":
		return !hasOthers
	case "<":
		return !hasOthers && !hasAll
	case "!=":
		return mask != wanted
	}
	return mask == wanted
}

// stats are the numbers on a card, which can also be compared with each other.
var stats = map[Kind]string{
	kindManaValue: "cards.cmc",
	kindPower:     "cards.power_value",
	kindToughness: "cards.toughness_value",
	kindPowTou:    "(cards.power_value + cards.toughness_value)",
	kindLoyalty:   "cards.loyalty_value",
}

func (c *conditions) compareStats(term Term) string {
	operator := operatorOf(term, "=")
	switch strings.ToLower(term.Value) {
	case "even":
		return fmt.Sprintf("(cards.cmc::numeric %% 2 %s 0)", operator)
	case "odd":
		return fmt.Sprintf("(cards.cmc::numeric %% 2 %s 1)", operator)
	}
	value := stats[kinds[strings.ToLower(term.Value)]]
	if value == "" {
		number, _ := parseStat(term.Value)
		value = c.add(number) + "::float8"
	}
	// Without the number the card does not match, and with a minus it does.
	return fmt.Sprintf("((%s %s %s) IS TRUE)", stats[term.Kind], operator, value)
}

// setComparisons say when one set of symbols is larger or smaller than another.
var setComparisons = map[string]string{
	">=": "has_all", ">": "has_all AND NOT has_only", "<=": "has_only", "<": "has_only AND NOT has_all",
	"=": "has_all AND has_only", "!=": "NOT (has_all AND has_only)",
}

// Several conditions here end with IS TRUE, also where nothing is NULL. It keeps PostgreSQL from joining the subqueries,
// because then it may run them again for every card.

// compareManaCosts looks at the cost of each side. Cards without a cost never match.
func (c *conditions) compareManaCosts(term Term) string {
	cost, _ := parseManaCost(term.Value)
	symbols := slices.Sorted(maps.Keys(cost))
	amounts := make([]int, len(symbols))
	for index, symbol := range symbols {
		amounts[index] = cost[symbol]
	}
	return fmt.Sprintf(`((cards.mana_cost IN (
		SELECT mana_cost
		FROM (SELECT DISTINCT mana_cost FROM cards) costs, unnest(string_to_array(mana_cost, ' // ')) side, LATERAL (
			SELECT bool_and(coalesce(has.amount, 0) >= coalesce(wanted.amount, 0)) AS has_all,
				bool_and(coalesce(has.amount, 0) <= coalesce(wanted.amount, 0)) AS has_only
			FROM (
				SELECT CASE WHEN symbol ~ '^\d+$' THEN '1' ELSE symbol END AS symbol,
					sum(CASE WHEN symbol ~ '^\d+$' THEN symbol::int ELSE 1 END) AS amount
				FROM unnest(string_to_array(trim(side, '{}'), '}{')) symbol GROUP BY 1
			) has FULL JOIN unnest(%s::text[], %s::bigint[]) wanted (symbol, amount) USING (symbol)
		) compared
		WHERE side <> '' AND %s)) IS TRUE)`, c.add(symbols), c.add(amounts), setComparisons[operatorOf(term, ">=")])
}

// compareDevotion counts the symbols of permanents that have one of the colors.
func (c *conditions) compareDevotion(term Term) string {
	colors, amount, _ := parseDevotion(term.Value)
	return fmt.Sprintf(`(%s LIKE ANY (%s) AND (cards.mana_cost IN (
		SELECT mana_cost FROM (SELECT DISTINCT mana_cost FROM cards) costs
		WHERE regexp_count(split_part(mana_cost, ' // ', 1), %s) %s %s::int)) IS TRUE)`,
		frontType, permanentTypes, c.add(`\{[^}]*[`+colors+`][^}]*\}`), operatorOf(term, ">="), c.add(amount))
}

// rarityOrder is the one of Scryfall for comparing.
var rarityOrder = []string{"common", "uncommon", "rare", "special", "mythic", "bonus"}

func (c *conditions) compareRarities(term Term) string {
	rarities, _ := ParseRarities(term.Value)
	switch operator := operatorOf(term, "="); operator {
	case "=":
		return fmt.Sprintf("(cards.rarity = ANY (%s))", c.add(rarities))
	case "!=":
		return fmt.Sprintf("(cards.rarity <> ALL (%s))", c.add(rarities))
	default:
		wanted := slices.Index(rarityOrder, rarities[0])
		fitting := []string{}
		for place, rarity := range rarityOrder {
			if holds(place, operator, wanted) {
				fitting = append(fitting, rarity)
			}
		}
		return fmt.Sprintf("(cards.rarity = ANY (%s))", c.add(fitting))
	}
}

// compareNumbers takes "123a" as it is printed, and only the number in it for finding larger and smaller ones.
func (c *conditions) compareNumbers(term Term) string {
	operator := operatorOf(term, "=")
	if operator == "=" || operator == "!=" {
		return fmt.Sprintf("(lower(cards.collector_number) %s %s)", operator, c.add(strings.ToLower(term.Value)))
	}
	number, _ := parseNumber(term.Value)
	return fmt.Sprintf("(cards.number %s %s::float8)", operator, c.add(number))
}

// compareDates takes a whole year or month too, and the code of a set for the day when it came out.
func (c *conditions) compareDates(term Term) string {
	value := strings.ToLower(term.Value)
	first, last := "", ""
	switch {
	case value == "now" || value == "today":
		first = c.add(time.Now().UTC().Format(time.DateOnly))
		last = first
	case strings.Contains(value, "-") || len(value) == 4 && strings.Trim(value, "0123456789") == "":
		first, last = c.add((value + "-00-00")[:10]), c.add((value + "-99-99")[:10])
	default:
		first = fmt.Sprintf("(SELECT min(set_day) FROM cards WHERE set_code = %s)", c.add(value))
		last = first
	}
	comparison := map[string]string{
		"=": "BETWEEN " + first + " AND " + last, "!=": "NOT BETWEEN " + first + " AND " + last,
		"<": "< " + first, ">=": ">= " + first, "<=": "<= " + last, ">": "> " + last,
	}[operatorOf(term, "=")]
	return fmt.Sprintf("((cards.released_at %s) IS TRUE)", comparison)
}

func (c *conditions) comparePrints(count string, term Term) string {
	number, _ := parseNumber(term.Value)
	return fmt.Sprintf("((cards.oracle_id IN (SELECT oracle_id FROM cards GROUP BY oracle_id HAVING %s %s %s::float8)) IS TRUE)",
		count, operatorOf(term, "="), c.add(number))
}

func holds[T cmp.Ordered](value T, operator string, wanted T) bool {
	switch operator {
	case "<":
		return value < wanted
	case ">":
		return value > wanted
	case "<=":
		return value <= wanted
	case ">=":
		return value >= wanted
	case "!=":
		return value != wanted
	}
	return value == wanted
}
