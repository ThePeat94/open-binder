package cards

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// Numbers and letters may stand alone, and symbols with two parts need their braces.
const manaSymbol = `\d{1,9}|[wubrgcsxyz]|\{(?:\d{1,9}|[wubrgcsxyz](?:/[wubrg])?(?:/p)?|2/[wubrg])\}`

var (
	manaCostPattern   = regexp.MustCompile("^(?:" + manaSymbol + ")+$")
	manaSymbolPattern = regexp.MustCompile(manaSymbol)
	devotionPattern   = regexp.MustCompile(`^(?:[wubrg]|\{[wubrg](?:/[wubrg])?\})`)
)

// parseManaCost counts the symbols in a cost such as "2WW" or "{2}{W/U}". Generic mana counts as so many "1".
func parseManaCost(value string) (map[string]int, bool) {
	value = strings.ToLower(value)
	if !manaCostPattern.MatchString(value) {
		return nil, false
	}
	cost := map[string]int{}
	for _, symbol := range manaSymbolPattern.FindAllString(value, -1) {
		symbol = strings.ToUpper(strings.Trim(symbol, "{}"))
		if number, err := strconv.Atoi(symbol); err == nil {
			cost["1"] += number
		} else {
			cost[inPrintedOrder(symbol)]++
		}
	}
	return cost, true
}

// inPrintedOrder turns "U/W" into "W/U", because the cards have the second color one or two places after the first.
func inPrintedOrder(symbol string) string {
	parts := strings.Split(symbol, "/")
	if len(parts) > 1 {
		first, second := slices.Index(Colors, parts[0]), slices.Index(Colors, parts[1])
		if first >= 0 && second >= 0 && (second-first+len(Colors))%len(Colors) > 2 {
			parts[0], parts[1] = parts[1], parts[0]
		}
	}
	return strings.Join(parts, "/")
}

// parseDevotion takes one symbol as often as wanted, for example "uu" or "{u/b}{u/b}".
func parseDevotion(value string) (colors string, amount int, ok bool) {
	value = strings.ToLower(value)
	symbol := devotionPattern.FindString(value)
	if symbol == "" || strings.ReplaceAll(value, symbol, "") != "" {
		return "", 0, false
	}
	return strings.ToUpper(strings.NewReplacer("{", "", "/", "", "}", "").Replace(symbol)), strings.Count(value, symbol), true
}
