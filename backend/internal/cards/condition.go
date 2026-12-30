package cards

import (
	"cmp"
	"fmt"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
)

// unsortedNames has the name of the collection for unsorted cards in every language of the interface.
const unsortedNames = "Unsorted / Ohne Kollektion"

var likeSpecials = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// Scope says what a search is for.
type Scope struct {
	// IsForPrints decides whether owning counts for the exact printing or for the card in any printing.
	IsForPrints bool
	// WithExtras also finds tokens and other extras when the search text does not ask for them.
	WithExtras bool
}

// Condition turns a search text into the condition for a query on the table cards. Its arguments have names that start
// with "q".
func Condition(search string, scope Scope) (string, pgx.NamedArgs) {
	// PostgreSQL refuses other texts.
	search = strings.ReplaceAll(strings.ToValidUTF8(search, "\uFFFD"), "\x00", "\uFFFD")
	c := &conditions{args: pgx.NamedArgs{}, scope: scope}
	query := ParseQuery(search)
	if query.Problem != nil {
		return "false", c.args
	}
	all := []string{cmp.Or(c.convert(query), "true")}
	if !c.scope.WithExtras {
		all = append(all, "NOT cards.is_extra")
	}
	return strings.Join(all, " AND "), c.args
}

type conditions struct {
	args  pgx.NamedArgs
	scope Scope
}

// add keeps a value and answers its place in the query.
func (c *conditions) add(value any) string {
	name := fmt.Sprintf("q%d", len(c.args)+1)
	c.args[name] = value
	return "@" + name
}

// anyOf leaves out terms with a problem or without a value, and alternatives in which nothing else is left. Otherwise
// "t:elf or c:pink" would find every card.
func (c *conditions) anyOf(alternatives [][]Term) string {
	var either []string
	for _, terms := range alternatives {
		var all []string
		for _, term := range terms {
			sql := c.convert(term)
			if sql != "" && term.IsNegated {
				sql = "NOT " + sql
			}
			if sql != "" {
				all = append(all, sql)
			}
		}
		if len(all) > 0 {
			either = append(either, strings.Join(all, " AND "))
		}
	}
	if len(either) == 0 {
		return ""
	}
	return "(" + strings.Join(either, " OR ") + ")"
}

// convert answers an empty string for a term that does not limit the search.
func (c *conditions) convert(term Term) string {
	if term.Kind == kindGroup {
		return c.anyOf(term.Alternatives)
	}
	if term.Problem != nil || term.Value == "" && !slices.Contains(comparedKinds, term.Kind) {
		return ""
	}
	switch term.Kind {
	case kindInclude:
		c.scope.WithExtras = true
	case kindName:
		name := NormalizeName(term.Value)
		if name == "" {
			return ""
		}
		pattern := c.add("%" + name + "%")
		return fmt.Sprintf("(cards.search_name LIKE %[1]s OR cards.search_flavor LIKE %[1]s)", pattern)
	case kindExactName:
		name := NormalizeName(term.Value)
		if name == "" {
			return ""
		}
		return fmt.Sprintf("(%s OR %s)", c.hasName("name", name), c.hasName("flavor_name", name))
	case kindType:
		return c.anyType(term.Value)
	case kindText:
		return fmt.Sprintf("(cards.rules_text ILIKE %s)", c.add(contains(term.Value)))
	case kindFullText:
		column := "cards.oracle_text"
		if strings.Contains(term.Value, "~") {
			column = "cards.rules_text"
		}
		return fmt.Sprintf("(%s ILIKE %s)", column, c.add(contains(term.Value)))
	case kindColor:
		return c.compareColors("cards.colors", term, ">=")
	case kindIdentity:
		return c.compareColors("cards.color_identity", term, "<=")
	case kindManaValue, kindPower, kindToughness, kindPowTou, kindLoyalty:
		return c.compareStats(term)
	case kindRarity:
		rarities, _ := ParseRarities(term.Value)
		return fmt.Sprintf("(cards.rarity = ANY (%s))", c.add(rarities))
	case kindSet:
		sets := ParseSets(strings.ToLower(term.Value))
		isCode := fmt.Sprintf("cards.set_code = ANY (%s)", c.add(sets))
		if term.Operator == "=" {
			return "(" + isCode + ")"
		}
		patterns := make([]string, len(sets))
		for index, set := range sets {
			patterns[index] = contains(set)
		}
		return fmt.Sprintf("(%s OR cards.set_name ILIKE ANY (%s))", isCode, c.add(patterns))
	case kindFormat:
		format, _ := ParseFormat(term.Value)
		return fmt.Sprintf("(cards.legal_in & %d <> 0)", 1<<slices.Index(Formats, format))
	case kindIs:
		return c.owned(">=", 1)
	case kindOwned:
		quantity, _ := parseNumber(term.Value)
		return c.owned(operatorOf(term, "="), quantity)
	case kindTag:
		return fmt.Sprintf(`(cards.oracle_id IN (
			SELECT card_tags.oracle_id FROM card_tags JOIN tags ON tags.id = card_tags.tag_id
			WHERE lower(tags.name) = lower(%s::text COLLATE "C")))`, c.add(term.Value))
	case kindCollection:
		pattern := contains(term.Value)
		if term.Operator == "=" {
			pattern = likeSpecials.Replace(term.Value)
		}
		return fmt.Sprintf(`(cards.id IN (
			SELECT entries.card_id FROM entries JOIN collections ON collections.id = entries.collection_id
			WHERE CASE WHEN collections.id = 0 THEN '%s' ELSE collections.name END ILIKE %s))`,
			unsortedNames, c.add(pattern))
	}
	return ""
}

// hasName compares the name on both sides together, and on each of them.
func (c *conditions) hasName(column, name string) string {
	search := map[string]string{"name": "search_name", "flavor_name": "search_flavor"}[column]
	return fmt.Sprintf(`cards.%[1]s LIKE %[2]s AND (cards.%[1]s = %[3]s OR %[3]s = ANY (string_to_array(%[4]s, ' | ')))`,
		search, c.add("%"+name+"%"), c.add(name), fmt.Sprintf(normalizedSides, "cards."+column))
}

// anyType takes "legendary creature,instant" for legendary creatures and instants.
func (c *conditions) anyType(value string) string {
	var types []string
	for words := range strings.SplitSeq(value, ",") {
		var all []string
		for word := range strings.FieldsSeq(words) {
			all = append(all, "cards.type_line ILIKE "+c.add(contains(word)))
		}
		if len(all) > 0 {
			types = append(types, "("+strings.Join(all, " AND ")+")")
		}
	}
	if len(types) == 0 {
		return ""
	}
	return "(" + strings.Join(types, " OR ") + ")"
}

// compareColors looks for the combinations of colors that fit, because there are only 32 of them.
func (c *conditions) compareColors(column string, term Term, usual string) string {
	letters, _ := ParseColors(term.Value)
	wanted := ColorMask(strings.Split(letters, ""))
	if wanted == 0 {
		usual = "="
	}
	fitting := []int{}
	for mask := range 1 << len(Colors) {
		if compareMasks(mask, operatorOf(term, usual), wanted) {
			fitting = append(fitting, mask)
		}
	}
	return fmt.Sprintf("(%s = ANY (%s))", column, c.add(fitting))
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

func (c *conditions) owned(operator string, quantity float64) string {
	column, key, view := "cards.oracle_id", "oracle_id", "owned_cards"
	if c.scope.IsForPrints {
		column, key, view = "cards.id", "card_id", "owned_prints"
	}
	// Cards without copies are not in the view.
	if holdsForNone(operator, quantity) {
		return fmt.Sprintf("(%s NOT IN (SELECT %s FROM %s WHERE NOT quantity %s %s::float8))",
			column, key, view, operator, c.add(quantity))
	}
	return fmt.Sprintf("(%s IN (SELECT %s FROM %s WHERE quantity %s %s::float8))",
		column, key, view, operator, c.add(quantity))
}

func holdsForNone(operator string, quantity float64) bool {
	switch operator {
	case "<":
		return 0 < quantity
	case ">":
		return 0 > quantity
	case "<=":
		return 0 <= quantity
	case ">=":
		return 0 >= quantity
	}
	return quantity == 0
}

// operatorOf answers what a colon usually means for this kind of term.
func operatorOf(term Term, usual string) string {
	if term.Operator == ":" {
		return usual
	}
	return term.Operator
}

func contains(value string) string { return "%" + likeSpecials.Replace(value) + "%" }
