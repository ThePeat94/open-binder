package cards

import (
	"fmt"
	"slices"
	"strings"

	"github.com/jackc/pgx/v5"
)

// unsortedNames has the name of the collection for unsorted cards in every language of the interface.
const unsortedNames = "Unsorted / Ohne Kollektion"

var likeSpecials = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

// Condition turns a search text into the condition for a query on the table cards. Its arguments have names that start
// with "q". IsForPrints decides whether owning counts for the exact printing or for the card in any printing.
func Condition(search string, isForPrints bool) (string, pgx.NamedArgs) {
	// PostgreSQL refuses other texts.
	search = strings.ReplaceAll(strings.ToValidUTF8(search, "\uFFFD"), "\x00", "\uFFFD")
	c := &conditions{args: pgx.NamedArgs{}, isForPrints: isForPrints}
	withExtras := false
	for _, term := range ParseQuery(search) {
		if term.Problem != nil {
			continue
		}
		withExtras = withExtras || term.Kind == kindInclude
		if sql := c.convert(term); sql != "" && term.IsNegated {
			c.all = append(c.all, "NOT "+sql)
		} else if sql != "" {
			c.all = append(c.all, sql)
		}
	}
	if !withExtras {
		c.all = append(c.all, "NOT cards.is_extra")
	}
	if len(c.all) == 0 {
		return "true", c.args
	}
	return strings.Join(c.all, " AND "), c.args
}

type conditions struct {
	all         []string
	args        pgx.NamedArgs
	isForPrints bool
}

// add keeps a value and answers its place in the query.
func (c *conditions) add(value any) string {
	name := fmt.Sprintf("q%d", len(c.args)+1)
	c.args[name] = value
	return "@" + name
}

// convert answers an empty string for a term that does not limit the search.
func (c *conditions) convert(term Term) string {
	switch term.Kind {
	case kindName:
		name := NormalizeName(term.Value)
		if name == "" {
			return ""
		}
		pattern := c.add("%" + name + "%")
		return fmt.Sprintf("(cards.search_name LIKE %[1]s OR cards.search_flavor LIKE %[1]s)", pattern)
	case kindType:
		return c.anyType(term.Value)
	case kindText:
		return fmt.Sprintf("(cards.oracle_text ILIKE %s)", c.add(contains(term.Value)))
	case kindColor:
		return c.compareColors("cards.colors", term, ">=")
	case kindIdentity:
		return c.compareColors("cards.color_identity", term, "<=")
	case kindManaValue:
		value, _ := parseNumber(term.Value)
		return fmt.Sprintf("(cards.cmc %s %s)", operatorOf(term, "="), c.add(value))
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

func (c *conditions) compareColors(column string, term Term, usual string) string {
	letters, _ := ParseColors(term.Value)
	mask := ColorMask(strings.Split(letters, ""))
	if mask == 0 {
		return fmt.Sprintf("(%s = 0)", column)
	}
	switch operatorOf(term, usual) {
	case ">=":
		return fmt.Sprintf("(%s & %d = %d)", column, mask, mask)
	case ">":
		return fmt.Sprintf("(%s & %d = %d AND %s <> %d)", column, mask, mask, column, mask)
	case "<=":
		return fmt.Sprintf("(%s & ~%d = 0)", column, mask)
	case "<":
		return fmt.Sprintf("(%s & ~%d = 0 AND %s <> %d)", column, mask, column, mask)
	}
	return fmt.Sprintf("(%s = %d)", column, mask)
}

func (c *conditions) owned(operator string, quantity float64) string {
	column, key, view := "cards.oracle_id", "oracle_id", "owned_cards"
	if c.isForPrints {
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
