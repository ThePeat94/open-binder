package decks

import (
	"maps"
	"regexp"
	"slices"
	"strings"
)

const curveEnd = 7

var (
	mana      = []string{"W", "U", "B", "R", "G", "C"}
	cardTypes = []string{
		"creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment", "land", "other",
	}
	// TypePriority decides about a card with several types, which is listed under the first of these.
	TypePriority = []string{
		"land", "creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment",
	}
	basicLands = []struct{ name, mana string }{
		{"Plains", "W"}, {"Island", "U"}, {"Swamp", "B"}, {"Mountain", "R"}, {"Forest", "G"},
	}
)

// Stats count the commander and the main deck. Only the price includes the sideboard.
type Stats struct {
	// Curve has the cards without lands per mana value. The last number stands for seven and more.
	Curve            []int    `json:"curve"`
	AverageManaValue *float64 `json:"averageManaValue"`
	// Symbols are the colored ones in the mana costs. A hybrid symbol counts for both colors.
	Symbols map[string]int `json:"symbols"`
	// Sources are cards that can make this mana, where lands that fetch a land count for what they can find.
	Sources map[string]Sources `json:"sources"`
	// Types count every card once, a creature that is also an artifact as a creature.
	Types map[string]int `json:"types"`
	Price float64        `json:"price"`
	// WithoutPrice are copies of cards that have no price in any printing.
	WithoutPrice int `json:"withoutPrice"`
}

type Sources struct {
	Lands  int `json:"lands"`
	Others int `json:"others"`
}

var manaSymbol = regexp.MustCompile(`\{([^}]+)\}`)

func NewStats(list []Card) Stats {
	stats := Stats{
		Curve:   make([]int, curveEnd+1),
		Symbols: map[string]int{},
		Sources: map[string]Sources{},
		Types:   map[string]int{},
	}
	for _, each := range mana {
		stats.Symbols[each], stats.Sources[each] = 0, Sources{}
	}
	for _, name := range cardTypes {
		stats.Types[name] = 0
	}

	played := filter(list, isPlayed)
	spells, manaValues := 0, 0.0
	for _, card := range played {
		if MainType(card.Card.TypeLine) == "land" {
			continue
		}
		stats.Curve[min(int(card.ManaValue), curveEnd)] += card.Quantity
		spells += card.Quantity
		manaValues += multiply(card.ManaValue, card.Quantity)
		for _, symbol := range manaSymbol.FindAllStringSubmatch(card.Card.ManaCost, -1) {
			halves := strings.Split(symbol[1], "/")
			for _, each := range mana {
				if slices.Contains(halves, each) {
					stats.Symbols[each] += card.Quantity
				}
			}
		}
	}
	if spells > 0 {
		stats.AverageManaValue = new(manaValues / float64(spells))
	}

	deckColors := slices.DeleteFunc(slices.Clone(mana), func(each string) bool {
		return each == "C" || stats.Symbols[each] == 0
	})
	for _, card := range played {
		mainType := MainType(card.Card.TypeLine)
		stats.Types[mainType] += card.Quantity
		for _, each := range producedMana(card, deckColors) {
			sources := stats.Sources[each]
			if mainType == "land" {
				sources.Lands += card.Quantity
			} else {
				sources.Others += card.Quantity
			}
			stats.Sources[each] = sources
		}
	}

	for _, card := range list {
		switch {
		case card.Section == Maybe:
		case card.Card.Price == nil:
			stats.WithoutPrice += card.Quantity
		default:
			stats.Price += multiply(*card.Card.Price, card.Quantity)
		}
	}
	return stats
}

// multiply rounds the product before it is added to something. Some processors would do both in one step, and then sums
// of prices end in other digits than on the next computer.
func multiply(value float64, quantity int) float64 { return float64(value * float64(quantity)) }

func isPlayed(card Card) bool { return card.Section == Commander || card.Section == Main }

// MainType is the type a card is listed under, taken from its front face.
func MainType(typeLine string) string {
	front, _, _ := strings.Cut(typeLine, " // ")
	words := strings.Split(strings.ToLower(front), " ")
	for _, name := range TypePriority {
		if slices.Contains(words, name) {
			return name
		}
	}
	return "other"
}

var (
	landType    = regexp.MustCompile(`\bLand\b`)
	explanation = regexp.MustCompile(`\([^)]*\)`)
	addsMana    = regexp.MustCompile(`: Add ([^.]*)`)
	anyColor    = regexp.MustCompile(`\b(color|colors|type)\b`)
	fetchedCard = regexp.MustCompile(`earch your library for (.*?) cards?\b`)
	anyLand     = regexp.MustCompile(`\bland$`)
)

// producedMana is the mana a permanent makes with its own abilities. "Any color" means the colors the deck needs.
func producedMana(card Card, deckColors []string) []string {
	isLand := landType.MatchString(card.Card.TypeLine)
	if mainType := MainType(card.Card.TypeLine); !isLand && (mainType == "instant" || mainType == "sorcery") {
		return nil
	}
	found := map[string]bool{}
	addAll := func(produced []string) {
		for _, each := range produced {
			found[each] = true
		}
	}
	text := card.Card.OracleText
	if !isLand {
		// The mana ability of basic land types is only an explanation, but on other cards those are about Treasures.
		text = explanation.ReplaceAllString(text, "")
	}
	for _, effect := range addsMana.FindAllStringSubmatch(text, -1) {
		for _, each := range mana {
			if strings.Contains(effect[1], "{"+each+"}") {
				found[each] = true
			}
		}
		if anyColor.MatchString(effect[1]) {
			addAll(deckColors)
		}
	}
	if isLand {
		for _, wanted := range fetchedCard.FindAllStringSubmatch(text, -1) {
			isBasic := false
			for _, basic := range basicLands {
				if strings.Contains(wanted[1], basic.name) {
					found[basic.mana], isBasic = true, true
				}
			}
			if !isBasic && anyLand.MatchString(wanted[1]) {
				addAll(deckColors)
			}
		}
	}
	return slices.Collect(maps.Keys(found))
}
