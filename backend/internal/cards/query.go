package cards

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/ThePeat94/open-binder/internal/apperr"
)

// Term is one part of a search text, for example -t:creature.
type Term struct {
	Kind      Kind
	Operator  string
	Value     string
	IsNegated bool
	// Problem tells why this part finds nothing. The search leaves it out.
	Problem *apperr.Message
}

type Kind string

const (
	kindName       Kind = "name"
	kindType       Kind = "type"
	kindText       Kind = "text"
	kindColor      Kind = "color"
	kindIdentity   Kind = "identity"
	kindManaValue  Kind = "mv"
	kindRarity     Kind = "rarity"
	kindSet        Kind = "set"
	kindFormat     Kind = "format"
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
	"color": kindColor, "c": kindColor,
	"identity": kindIdentity, "id": kindIdentity, "ci": kindIdentity,
	"mv": kindManaValue, "cmc": kindManaValue,
	"rarity": kindRarity, "r": kindRarity,
	"set": kindSet, "s": kindSet, "e": kindSet,
	"format": kindFormat, "f": kindFormat,
	"include": kindInclude,
	"is":      kindIs,
	"owned":   kindOwned,
	"tag":     kindTag,
	"in":      kindCollection,
}

var colorNames = map[string]string{
	"white": "W", "blue": "U", "black": "B", "red": "R", "green": "G", "colorless": "", "c": "",
	"azorius": "WU", "dimir": "UB", "rakdos": "BR", "gruul": "RG", "selesnya": "WG",
	"orzhov": "WB", "izzet": "UR", "golgari": "BG", "boros": "WR", "simic": "UG",
	"esper": "WUB", "grixis": "UBR", "jund": "BRG", "naya": "WRG", "bant": "WUG",
	"abzan": "WBG", "jeskai": "WUR", "sultai": "UBG", "mardu": "WBR", "temur": "URG",
}

var rarityLetters = map[string]string{"c": "common", "u": "uncommon", "r": "rare", "m": "mythic"}

var (
	termPattern    = regexp.MustCompile(`(-?)(?:([a-zA-Z]+)(<=|>=|[:=<>]))?("(?:\\.|[^"\\])*"?|[^\s\v\pZ\x{feff}"]+)`)
	escapedPattern = regexp.MustCompile(`\\(.)`)
	numberPattern  = regexp.MustCompile(`^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$`)
)

// ParseQuery follows the same rules as frontend/src/shared/query.ts, see examples/queries.json.
func ParseQuery(search string) []Term {
	matches := termPattern.FindAllStringSubmatch(search, -1)
	terms := make([]Term, 0, len(matches))
	for _, match := range matches {
		minus, key, operator, value := match[1], match[2], match[3], match[4]
		if quoted, ok := strings.CutPrefix(value, `"`); ok {
			value = escapedPattern.ReplaceAllString(strings.TrimSuffix(quoted, `"`), "$1")
		}
		term := Term{Kind: kindName, Operator: ":", Value: value, IsNegated: minus != ""}
		if key != "" {
			term.Kind, term.Operator = kinds[strings.ToLower(key)], operator
		}
		if term.Kind == "" {
			term.Kind, term.Problem = kindUnknown, new(apperr.NewMessage("unknownField", apperr.Params{"key": key}))
		} else {
			term.Problem = term.findProblem()
		}
		terms = append(terms, term)
	}
	return terms
}

func (t Term) findProblem() *apperr.Message {
	id, isValid := "", true
	switch t.Kind {
	case kindColor, kindIdentity:
		id = "notAColor"
		_, isValid = ParseColors(t.Value)
	case kindManaValue:
		id = "notAManaValue"
		_, isValid = parseNumber(t.Value)
	case kindRarity:
		id = "notARarity"
		_, isValid = ParseRarities(t.Value)
	case kindFormat:
		id = "notAFormat"
		_, isValid = ParseFormat(t.Value)
	case kindOwned:
		id = "notAQuantity"
		_, isValid = parseNumber(t.Value)
	case kindIs:
		if t.Value != "owned" {
			return new(apperr.NewMessage("onlyIsOwned", nil))
		}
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

func ParseFormat(value string) (string, bool) {
	lower := strings.ToLower(value)
	if lower == "edh" {
		return "commander", true
	}
	return lower, slices.Contains(Formats, lower)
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
