package cards

import (
	"cmp"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/ThePeat94/open-binder/internal/apperr"
)

// Term is one part of a search text, for example -t:creature, or a group of them in brackets.
type Term struct {
	Kind      Kind
	Operator  string
	Value     string
	IsNegated bool
	// Alternatives are only in a group. A card has to match all terms of at least one of them.
	Alternatives [][]Term
	// Problem tells why this part finds nothing. The search leaves it out.
	Problem *apperr.Message
}

type Kind string

const (
	kindGroup      Kind = "group"
	kindName       Kind = "name"
	kindExactName  Kind = "exact"
	kindType       Kind = "type"
	kindText       Kind = "text"
	kindFullText   Kind = "fulltext"
	kindColor      Kind = "color"
	kindIdentity   Kind = "identity"
	kindManaCost   Kind = "mana"
	kindDevotion   Kind = "devotion"
	kindManaValue  Kind = "mv"
	kindPower      Kind = "power"
	kindToughness  Kind = "toughness"
	kindPowTou     Kind = "powtou"
	kindLoyalty    Kind = "loyalty"
	kindRarity     Kind = "rarity"
	kindSet        Kind = "set"
	kindFormat     Kind = "format"
	kindBanned     Kind = "banned"
	kindRestricted Kind = "restricted"
	kindArtist     Kind = "artist"
	kindNumber     Kind = "number"
	kindDate       Kind = "date"
	kindPrice      Kind = "price"
	kindPrints     Kind = "prints"
	kindSets       Kind = "sets"
	kindPrinted    Kind = "printed"
	kindInclude    Kind = "include"
	kindIs         Kind = "is"
	kindOwned      Kind = "owned"
	kindTag        Kind = "tag"
	kindCollection Kind = "collection"
	kindUnknown    Kind = "unknown"
)

var kinds = map[string]Kind{
	"name": kindName, "n": kindName,
	"type": kindType, "t": kindType,
	"oracle": kindText, "o": kindText,
	"fulloracle": kindFullText, "fo": kindFullText,
	"color": kindColor, "c": kindColor,
	"identity": kindIdentity, "id": kindIdentity, "ci": kindIdentity,
	"mana": kindManaCost, "m": kindManaCost,
	"devotion":  kindDevotion,
	"manavalue": kindManaValue, "mv": kindManaValue, "cmc": kindManaValue,
	"power": kindPower, "pow": kindPower,
	"toughness": kindToughness, "tou": kindToughness,
	"powtou": kindPowTou, "pt": kindPowTou,
	"loyalty": kindLoyalty, "loy": kindLoyalty,
	"rarity": kindRarity, "r": kindRarity,
	"set": kindSet, "s": kindSet, "edition": kindSet, "e": kindSet,
	"format": kindFormat, "f": kindFormat,
	"banned":     kindBanned,
	"restricted": kindRestricted,
	"artist":     kindArtist, "a": kindArtist,
	"number": kindNumber, "cn": kindNumber,
	"date": kindDate, "year": kindDate,
	"eur":    kindPrice,
	"prints": kindPrints, "paperprints": kindPrints,
	"sets": kindSets, "papersets": kindSets,
	"in":      kindPrinted,
	"include": kindInclude,
	"is":      kindIs, "not": kindIs,
	"owned":      kindOwned,
	"tag":        kindTag,
	"collection": kindCollection, "col": kindCollection,
}

// missingFields are the ones that only Scryfall has.
var missingFields = []string{
	"keyword", "kw", "produces", "flavor", "ft", "watermark", "wm", "border", "frame", "stamp", "st", "block", "b",
	"group", "g", "cube", "otag", "oracletag", "function", "atag", "arttag", "art", "language", "lang", "game",
	"usd", "tix", "edhrec", "edhrecrank", "new", "has", "artists", "illustrations", "cheapest",
}

// comparedKinds are the kinds with values that can be larger or smaller. For the others, != is the same as a minus.
var comparedKinds = []Kind{
	kindColor, kindIdentity, kindManaCost, kindDevotion, kindManaValue, kindPower, kindToughness, kindPowTou, kindLoyalty,
	kindRarity, kindNumber, kindDate, kindPrice, kindPrints, kindSets, kindOwned,
}

var colorNames = map[string]string{
	"white": "W", "blue": "U", "black": "B", "red": "R", "green": "G", "colorless": "", "c": "",
	"azorius": "WU", "dimir": "UB", "rakdos": "BR", "gruul": "RG", "selesnya": "WG",
	"orzhov": "WB", "izzet": "UR", "golgari": "BG", "boros": "WR", "simic": "UG",
	"esper": "WUB", "grixis": "UBR", "jund": "BRG", "naya": "WRG", "bant": "WUG",
	"abzan": "WBG", "jeskai": "WUR", "sultai": "UBG", "mardu": "WBR", "temur": "URG",
	"silverquill": "WB", "prismari": "UR", "witherbloom": "BG", "lorehold": "WR", "quandrix": "UG",
	"chaos": "UBRG", "aggression": "WBRG", "altruism": "WURG", "growth": "WUBG", "artifice": "WUBR",
}

var rarityLetters = map[string]string{"c": "common", "u": "uncommon", "r": "rare", "m": "mythic"}

var (
	tokenPattern = regexp.MustCompile(
		`(-?)([()])|(-?)(?:(!)|([a-zA-Z]+)(<=|>=|!=|[:=<>]))?("(?:\\.|[^"\\])*"?|[^\s\v\pZ\x{feff}"()]+)`)
	escapedPattern    = regexp.MustCompile(`\\(.)`)
	numberPattern     = regexp.MustCompile(`^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$`)
	colorCountPattern = regexp.MustCompile(`^(?i:\d|m|multicolor|multicolored)$`)
	datePattern       = regexp.MustCompile(`^(\d{4}(-\d{2}(-\d{2})?)?|now|today|[a-z0-9]{2,6})$`)
)

// Anybody may send a search, so one alone must not keep the database busy.
const (
	maxTerms    = 100
	maxDepth    = 10
	costlyTerms = 10
)

// costlyKinds go through all cards once more, so one of them counts like costlyTerms others.
var costlyKinds = []Kind{kindManaCost, kindDevotion, kindArtist, kindPrints, kindSets, kindPrinted}

// ParseQuery answers the whole text as one group. It has a problem when nobody can tell what belongs together. The
// rules are the same as in frontend/src/shared/query.ts, see examples/queries.json.
func ParseQuery(search string) Term {
	groups := []Term{newGroup(false)}
	terms := 0
	var problem *apperr.Message
	for _, token := range tokenPattern.FindAllStringSubmatch(search, -1) {
		inner := &groups[len(groups)-1]
		switch {
		case token[2] == "(":
			groups = append(groups, newGroup(token[1] != ""))
		case token[2] == ")" && len(groups) > 1:
			groups = closeGroup(groups)
		case token[2] == ")":
			problem = cmp.Or(problem, new(apperr.NewMessage("loneBracket", nil)))
		case strings.EqualFold(token[0], "or"):
			inner.Alternatives = append(inner.Alternatives, nil)
		default:
			term := readTerm(token)
			terms++
			if slices.Contains(costlyKinds, term.Kind) {
				terms += costlyTerms - 1
			}
			inner.add(term)
		}
		if terms > maxTerms || len(groups)-1 > maxDepth {
			problem = cmp.Or(problem, new(apperr.NewMessage("tooManyTerms", nil)))
		}
	}
	for len(groups) > 1 {
		groups = closeGroup(groups)
	}
	query := groups[0].withoutGaps()
	query.Problem = problem
	return query
}

func newGroup(isNegated bool) Term {
	return Term{Kind: kindGroup, IsNegated: isNegated, Alternatives: [][]Term{nil}}
}

func (t *Term) add(term Term) {
	last := &t.Alternatives[len(t.Alternatives)-1]
	*last = append(*last, term)
}

// closeGroup puts the last group into the one around it, unless there is nothing in it.
func closeGroup(groups []Term) []Term {
	outer, group := groups[:len(groups)-1], groups[len(groups)-1].withoutGaps()
	if len(group.Alternatives) > 0 {
		outer[len(outer)-1].add(group)
	}
	return outer
}

// withoutGaps ignores an "or" with nothing on one of its sides, as while somebody is typing.
func (t Term) withoutGaps() Term {
	t.Alternatives = slices.DeleteFunc(t.Alternatives, func(terms []Term) bool { return len(terms) == 0 })
	return t
}

func readTerm(token []string) Term {
	key, operator, value := token[5], token[6], token[7]
	if quoted, ok := strings.CutPrefix(value, `"`); ok {
		value = escapedPattern.ReplaceAllString(strings.TrimSuffix(quoted, `"`), "$1")
	}
	term := Term{Kind: kindName, Operator: ":", Value: value, IsNegated: token[3] != ""}
	if token[4] != "" {
		term.Kind = kindExactName
	}
	if key != "" {
		term.Kind, term.Operator = kinds[strings.ToLower(key)], operator
	}
	if term.Kind == "" {
		id := "unknownField"
		if slices.Contains(missingFields, strings.ToLower(key)) {
			id = "missingField"
		}
		term.Kind, term.Problem = kindUnknown, new(apperr.NewMessage(id, apperr.Params{"key": key}))
		return term
	}
	if strings.EqualFold(key, "not") {
		term.IsNegated = !term.IsNegated
	}
	term.Problem = term.findProblem()
	if !slices.Contains(comparedKinds, term.Kind) {
		if operator == "!=" {
			term.IsNegated, term.Operator = !term.IsNegated, "="
		} else if strings.ContainsAny(operator, "<>") {
			term.Problem = new(apperr.NewMessage("onlyEquals", apperr.Params{"key": key}))
		}
	}
	return term
}

func (t Term) findProblem() *apperr.Message {
	id, isValid := "", true
	switch t.Kind {
	case kindColor, kindIdentity:
		id = "notAColor"
		_, isValid = ParseColors(t.Value)
		isValid = isValid || colorCountPattern.MatchString(t.Value)
	case kindManaCost:
		id = "notAManaCost"
		_, isValid = parseManaCost(t.Value)
	case kindDevotion:
		id = "notADevotion"
		_, _, isValid = parseDevotion(t.Value)
	case kindManaValue:
		id = "notAManaValue"
		isValid = t.isStat() || t.isParity() && !strings.ContainsAny(t.Operator, "<>")
	case kindPower, kindToughness, kindPowTou, kindLoyalty:
		id = "notANumber"
		isValid = t.isStat()
	case kindRarity:
		id = "notARarity"
		rarities, _ := ParseRarities(t.Value)
		isValid = len(rarities) == 1 || len(rarities) > 1 && !strings.ContainsAny(t.Operator, "<>")
	case kindNumber:
		id = "notANumber"
		_, isNumber := parseNumber(t.Value)
		isValid = t.Value != "" && (isNumber || !strings.ContainsAny(t.Operator, "<>"))
	case kindDate:
		id = "notADate"
		isValid = datePattern.MatchString(strings.ToLower(t.Value))
	case kindPrice, kindPrints, kindSets:
		id = "notANumber"
		_, isValid = parseNumber(t.Value)
	case kindFormat, kindBanned, kindRestricted:
		id = "notAFormat"
		_, isValid = ParseFormat(t.Value)
	case kindOwned:
		id = "notAQuantity"
		_, isValid = parseNumber(t.Value)
	case kindIs:
		id = "notAnIs"
		value := strings.ToLower(t.Value)
		isValid = value == "owned" || properties[value] != ""
	case kindInclude:
		if t.Value != "extras" {
			return new(apperr.NewMessage("onlyIncludeExtras", nil))
		}
	}
	if isValid {
		return nil
	}
	return new(apperr.NewMessage(id, apperr.Params{"value": t.Value}))
}

// isStat accepts numbers, "*" and other numbers on the card, as in pow>tou.
func (t Term) isStat() bool {
	_, isNumber := parseStat(t.Value)
	return isNumber || stats[kinds[strings.ToLower(t.Value)]] != ""
}

func (t Term) isParity() bool {
	return slices.Contains([]string{"even", "odd"}, strings.ToLower(t.Value))
}

// ParseColors answers letters in the order WUBRG, and none for colorless.
func ParseColors(value string) (string, bool) {
	lower := strings.ToLower(value)
	if named, ok := colorNames[lower]; ok {
		return named, true
	}
	upper := strings.ToUpper(lower)
	if upper == "" || strings.Trim(upper, strings.Join(Colors, "")) != "" {
		return "", false
	}
	letters := ""
	for _, color := range Colors {
		if strings.Contains(upper, color) {
			letters += color
		}
	}
	return letters, true
}

func ParseRarities(value string) ([]string, bool) {
	rarities := strings.Split(strings.ToLower(value), ",")
	for index, rarity := range rarities {
		if long, ok := rarityLetters[rarity]; ok {
			rarities[index] = long
		} else if !slices.Contains(Rarities, rarity) {
			return nil, false
		}
	}
	return rarities, true
}

// ParseSets reads "ltr,ltc" as two sets. Every code has a letter, so "Warhammer 40,000" is not a list.
func ParseSets(value string) []string {
	sets := strings.Split(value, ",")
	for _, set := range sets {
		if !strings.ContainsFunc(set, unicode.IsLetter) {
			return []string{value}
		}
	}
	return sets
}

// otherFormats are the ones of Scryfall that only the search knows. Decks do not have them.
var otherFormats = []string{
	"future", "historic", "timeless", "gladiator", "penny", "standardbrawl", "competitivebrawl", "alchemy", "duel", "predh",
	"tlr",
}

func ParseFormat(value string) (string, bool) {
	lower := strings.ToLower(value)
	if lower == "edh" {
		return "commander", true
	}
	return lower, slices.Contains(Formats, lower) || slices.Contains(otherFormats, lower)
}

// parseStat counts "*" as 0, like the columns with these numbers.
func parseStat(value string) (float64, bool) {
	if value == "*" {
		return 0, true
	}
	return parseNumber(value)
}

func parseNumber(value string) (float64, bool) {
	value = strings.TrimSpace(value)
	if value == "" {
		return 0, true
	}
	if !numberPattern.MatchString(value) {
		return 0, false
	}
	// A number that is too large becomes infinite, and that is fine for comparing.
	number, _ := strconv.ParseFloat(value, 64)
	return number, true
}
