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

const (
	permanentTypes = `'{%Artifact%,%Battle%,%Creature%,%Enchantment%,%Land%,%Planeswalker%}'`
	frontType      = "split_part(cards.type_line, ' // ', 1)"
)

// properties are what "is:" can ask for, besides "owned".
var properties = map[string]string{
	"nonfoil":   "('nonfoil' = ANY (cards.finishes))",
	"foil":      "('foil' = ANY (cards.finishes))",
	"etched":    "('etched' = ANY (cards.finishes))",
	"permanent": "(cards.type_line LIKE ANY (" + permanentTypes + "))",
	"spell": "(cards.type_line LIKE ANY ('{%Instant%,%Sorcery%}') OR " + frontType + " LIKE ANY (" + permanentTypes + ") AND " +
		frontType + " NOT LIKE ALL ('{%Land%,%Token%}'))",
	"historic": "(cards.type_line LIKE ANY ('{%Artifact%,%Legendary%,%Saga%}'))",
}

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
		all = append(all, "("+strings.Join(append([]string{"NOT cards.is_extra"}, c.extras...), " OR ")+")")
	}
	return strings.Join(all, " AND "), c.args
}

type conditions struct {
	args  pgx.NamedArgs
	scope Scope
	// extras has a condition for each part of the search that asks for certain extras by their set or type.
	extras []string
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
			extras := c.extras
			sql := c.convert(term)
			if sql != "" && term.IsNegated {
				sql, c.extras = "NOT "+sql, extras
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
	case kindManaCost:
		return c.compareManaCosts(term)
	case kindDevotion:
		return c.compareDevotion(term)
	case kindManaValue, kindPower, kindToughness, kindPowTou, kindLoyalty:
		return c.compareStats(term)
	case kindRarity:
		return c.compareRarities(term)
	case kindArtist:
		return c.hasArtist(term.Value)
	case kindNumber:
		return c.compareNumbers(term)
	case kindDate:
		return c.compareDates(term)
	case kindPrice:
		price, _ := parseNumber(term.Value)
		return fmt.Sprintf("((cards.price %s %s::float8) IS TRUE)", operatorOf(term, "="), c.add(price))
	case kindPrints:
		return c.comparePrints("count(*)", term)
	case kindSets:
		return c.comparePrints("count(DISTINCT set_code)", term)
	case kindSet:
		sets := ParseSets(strings.ToLower(term.Value))
		isCode := fmt.Sprintf("cards.set_code = ANY (%s)", c.add(sets))
		c.extras = append(c.extras, isCode)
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
		if index := slices.Index(Formats, format); index >= 0 {
			return fmt.Sprintf("(cards.legal_in & %d <> 0)", 1<<index)
		}
		return fmt.Sprintf("((cards.legalities ->> %s IN ('legal', 'restricted')) IS TRUE)", c.add(format))
	case kindPrinted:
		return c.wasPrintedIn(term)
	case kindBanned, kindRestricted:
		format, _ := ParseFormat(term.Value)
		return fmt.Sprintf("((cards.legalities ->> %s = '%s') IS TRUE)", c.add(format), term.Kind)
	case kindIs:
		if property := properties[strings.ToLower(term.Value)]; property != "" {
			return property
		}
		return c.owned(">=", 1)
	case kindOwned:
		quantity, _ := parseNumber(term.Value)
		return c.owned(operatorOf(term, "="), quantity)
	case kindTag:
		return fmt.Sprintf(`(cards.oracle_id IN (
			SELECT card_tags.oracle_id FROM card_tags JOIN tags ON tags.id = card_tags.tag_id
			WHERE lower(tags.name) = lower(%s::text COLLATE "C")))`, c.add(term.Value))
	case kindCollection:
		return c.isInCollection(term)
	}
	return ""
}

func (c *conditions) isInCollection(term Term) string {
	pattern := contains(term.Value)
	if term.Operator == "=" {
		pattern = likeSpecials.Replace(term.Value)
	}
	return fmt.Sprintf(`(cards.id IN (
		SELECT entries.card_id FROM entries JOIN collections ON collections.id = entries.collection_id
		WHERE CASE WHEN collections.id = 0 THEN '%s' ELSE collections.name END ILIKE %s))`,
		unsortedNames, c.add(pattern))
}

// wasPrintedIn takes rarities or codes of sets. Before "col:", the word was "in:" for collections too, and old links
// still have it.
func (c *conditions) wasPrintedIn(term Term) string {
	const printed = "((cards.oracle_id IN (SELECT oracle_id FROM cards WHERE %s = ANY (%s))) IS TRUE)"
	if rarities, ok := ParseRarities(term.Value); ok {
		return fmt.Sprintf(printed, "rarity", c.add(rarities))
	}
	sets := c.add(ParseSets(strings.ToLower(term.Value)))
	return fmt.Sprintf("("+printed+" OR NOT EXISTS (SELECT FROM cards WHERE set_code = ANY (%s)) AND %s)",
		"set_code", sets, sets, c.isInCollection(term))
}

// hasName compares the name on both sides together, and on each of them.
func (c *conditions) hasName(column, name string) string {
	search := map[string]string{"name": "search_name", "flavor_name": "search_flavor"}[column]
	// Taking the name apart is slow, so this comes last.
	return fmt.Sprintf(`cards.%[1]s LIKE %[2]s AND ' ' || cards.%[1]s || ' ' LIKE %[3]s
		AND (cards.%[1]s = %[4]s OR %[4]s = ANY (string_to_array(%[5]s, ' | ')))`,
		search, c.add("%"+name+"%"), c.add("% "+name+" %"), c.add(name), fmt.Sprintf(normalizedSides, "cards."+column))
}

// hasArtist ignores accents and punctuation. Names in other letters have nothing else.
func (c *conditions) hasArtist(value string) string {
	artist, pattern := "artist", contains(value)
	if name := NormalizeName(value); name != "" {
		artist, pattern = fmt.Sprintf(normalizedSides, "artist"), "%"+name+"%"
	}
	return fmt.Sprintf(`((cards.artist IN (
		SELECT artist FROM (SELECT DISTINCT artist FROM cards) artists WHERE %s ILIKE %s)) IS TRUE)`, artist, c.add(pattern))
}

// extraTypes are words that only extras have in their type.
var extraTypes = []string{"token", "emblem", "card", "scheme", "plane", "phenomenon", "vanguard", "dungeon", "rank"}

// anyType takes "legendary creature,instant" for legendary creatures and instants.
func (c *conditions) anyType(value string) string {
	var types []string
	for words := range strings.SplitSeq(value, ",") {
		var all []string
		for word := range strings.FieldsSeq(words) {
			sql := "cards.type_line ILIKE " + c.add(contains(word))
			if slices.Contains(extraTypes, strings.ToLower(word)) {
				// Planes are not planeswalkers.
				sql = "cards.type_line ~* " + c.add(`\m`+word+`\M`)
				c.extras = append(c.extras, sql)
			}
			all = append(all, sql)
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

func (c *conditions) owned(operator string, quantity float64) string {
	column, key, view := "cards.oracle_id", "oracle_id", "owned_cards"
	if c.scope.IsForPrints {
		column, key, view = "cards.id", "card_id", "owned_prints"
	}
	// Cards without copies are not in the view.
	if holds(0, operator, quantity) {
		return fmt.Sprintf("(%s NOT IN (SELECT %s FROM %s WHERE NOT quantity %s %s::float8))",
			column, key, view, operator, c.add(quantity))
	}
	return fmt.Sprintf("(%s IN (SELECT %s FROM %s WHERE quantity %s %s::float8))",
		column, key, view, operator, c.add(quantity))
}

// operatorOf answers what a colon usually means for this kind of term.
func operatorOf(term Term, usual string) string {
	if term.Operator == ":" {
		return usual
	}
	return term.Operator
}

func contains(value string) string { return "%" + likeSpecials.Replace(value) + "%" }
