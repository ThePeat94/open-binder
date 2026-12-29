package decks

import (
	"encoding/json"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

const (
	minSize      = 60
	maxSideboard = 15
	// Unlimited is a limit that no deck reaches.
	Unlimited = math.MaxInt
)

var (
	commanderDeckSize = map[string]int{"commander": 100, "paupercommander": 100, "brawl": 100, "oathbreaker": 60}
	numberWords       = []string{
		"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
	}
)

type Problem struct {
	Kind    string         `json:"kind"`
	Message apperr.Message `json:"message"`
	// OracleID is the card the message is about, empty when it is about the whole deck.
	OracleID Optional `json:"oracleId"`
}

func deckProblem(kind, id string, params apperr.Params) Problem {
	return Problem{Kind: kind, Message: apperr.NewMessage(id, params)}
}

func cardProblem(kind, id string, card Card, params apperr.Params) Problem {
	return Problem{Kind: kind, Message: apperr.NewMessage(id, params), OracleID: Optional(card.Card.OracleID)}
}

// CopyLimit is how many copies of a card a deck may have, where all its printings count together. It only looks at the
// legality, the type and the text of the printings.
func CopyLimit(format string, printings []Card) int {
	if format == "" || len(printings) == 0 {
		return Unlimited
	}
	if slices.ContainsFunc(printings, isRestricted) {
		return 1
	}
	if limit, ok := ownLimit(printings[0]); ok {
		return limit
	}
	if _, needsCommander := commanderDeckSize[format]; needsCommander {
		return 1
	}
	return 4
}

// Check finds everything that is wrong with a deck except the conditions of companions. Cards under "maybe" do not
// count.
func Check(format string, list []Card) []Problem {
	problems := []Problem{}
	if format == "" {
		return problems
	}
	positions := map[string]int{}
	for _, problem := range findProblems(format, list) {
		message, _ := json.Marshal(problem.Message)
		if position, isKnown := positions[string(message)]; isKnown {
			problems[position] = problem
			continue
		}
		positions[string(message)] = len(problems)
		problems = append(problems, problem)
	}
	return problems
}

func findProblems(format string, list []Card) []Problem {
	played := filter(list, func(card Card) bool { return card.Section != Maybe })
	commanders := filter(played, func(card Card) bool { return card.Section == Commander })
	side := filter(played, func(card Card) bool { return card.Section == Side })
	size := count(played) - count(side)
	exactSize, needsCommander := commanderDeckSize[format]
	var problems []Problem

	if !needsCommander {
		if size < minSize {
			problems = append(problems, deckProblem("size", "deckTooSmall", apperr.Params{"missing": minSize - size}))
		}
		if cards := count(side); cards > maxSideboard {
			params := apperr.Params{"cards": cards, "limit": maxSideboard}
			problems = append(problems, deckProblem("sideboard", "sideboardTooLarge", params))
		}
		for _, card := range commanders {
			params := apperr.Params{"card": card.title(), "format": format}
			problems = append(problems, cardProblem("commander", "cannotLeadInFormat", card, params))
		}
		problems = append(problems, checkCopies(format, played)...)
		return append(problems, checkLegality(format, played)...)
	}

	if format == "oathbreaker" {
		problems = checkOathbreakers(commanders)
	} else {
		problems = checkCommanders(format, commanders)
	}
	if size < exactSize {
		problems = append(problems, deckProblem("size", "deckTooSmall", apperr.Params{"missing": exactSize - size}))
	}
	hasNoMaximum := slices.ContainsFunc(commanders, func(card Card) bool {
		return strings.Contains(card.rulebreaker(), "no maximum deck size")
	})
	if size > exactSize && !hasNoMaximum {
		problems = append(problems, deckProblem("size", "deckTooLarge", apperr.Params{"extra": size - exactSize}))
	}
	if len(side) > 0 && !isCompanion(side) {
		problems = append(problems, deckProblem("sideboard", "onlyCompanion", nil))
	}
	problems = append(problems, checkCopies(format, played)...)
	problems = append(problems, checkLegality(format, filter(played, func(card Card) bool {
		return format != "paupercommander" || card.Section != Commander
	}))...)
	return append(problems, checkIdentity(format, commanders, played)...)
}

func filter(list []Card, isWanted func(card Card) bool) []Card {
	var wanted []Card
	for _, card := range list {
		if isWanted(card) {
			wanted = append(wanted, card)
		}
	}
	return wanted
}

func count(list []Card) int {
	sum := 0
	for _, card := range list {
		sum += card.Quantity
	}
	return sum
}

func (c Card) title() string {
	front, _, _ := strings.Cut(c.Card.Name, " // ")
	return front
}

func (c Card) frontType() string {
	front, _, _ := strings.Cut(c.Card.TypeLine, " // ")
	return front
}

func (c Card) isType(name string) bool {
	for word := range strings.SplitSeq(c.frontType(), " ") {
		if word == name {
			return true
		}
	}
	return false
}

func (c Card) isBasicLand() bool { return c.isType("Basic") && c.isType("Land") }

func isRestricted(card Card) bool { return card.Legality == "restricted" }

func isPlaneswalker(card Card) bool { return card.isType("Planeswalker") }

func isInstantOrSorcery(card Card) bool { return card.isType("Instant") || card.isType("Sorcery") }

var companionAbility = regexp.MustCompile(`(?m)^Companion —`)

func isCompanion(side []Card) bool {
	return len(side) == 1 && side[0].Quantity == 1 && companionAbility.MatchString(side[0].Card.OracleText)
}

func checkCopies(format string, played []Card) []Problem {
	var problems []Problem
	for _, printings := range groupByCard(played) {
		first, copies, limit := printings[0], count(printings), CopyLimit(format, printings)
		if copies > limit {
			problems = append(problems, cardProblem("copies", "tooManyCopies", first, apperr.Params{
				"card": first.title(), "copies": copies, "limit": limit,
				"isRestricted": slices.ContainsFunc(printings, isRestricted),
			}))
		}
	}
	return problems
}

// groupByCard puts the printings of a card together, in the order in which the cards appear.
func groupByCard(list []Card) [][]Card {
	var groups [][]Card
	positions := map[string]int{}
	for _, card := range list {
		position, isKnown := positions[card.Card.OracleID]
		if !isKnown {
			position = len(groups)
			positions[card.Card.OracleID] = position
			groups = append(groups, nil)
		}
		groups[position] = append(groups[position], card)
	}
	return groups
}

var limitInText = regexp.MustCompile(`deck can have (?:any number of|up to (\w+)) cards named`)

func ownLimit(card Card) (int, bool) {
	if card.isBasicLand() {
		return Unlimited, true
	}
	amount := limitInText.FindStringSubmatch(card.Card.OracleText)
	if amount == nil {
		return 0, false
	}
	if amount[1] == "" {
		return Unlimited, true
	}
	return slices.Index(numberWords, amount[1]), true
}

func checkLegality(format string, played []Card) []Problem {
	var problems []Problem
	for _, card := range played {
		id := "notLegal"
		switch {
		case card.Legality == "legal" || card.Legality == "restricted":
			continue
		case card.Legality == "banned":
			id = "banned"
		case card.LegalInOtherPrinting:
			id = "legalInOtherPrinting"
		}
		params := apperr.Params{"card": card.title(), "format": format}
		problems = append(problems, cardProblem("legality", id, card, params))
	}
	return problems
}

func checkCommanders(format string, commanders []Card) []Problem {
	hasTwo := len(commanders) == 2
	switch {
	case len(commanders) == 0:
		return []Problem{deckProblem("commander", "noCommander", nil)}
	case len(commanders) > 2:
		return []Problem{deckProblem("commander", "tooManyCommanders", nil)}
	case hasTwo && !canPair(commanders[0], commanders[1]):
		return []Problem{cannotPair(commanders[0], commanders[1])}
	}
	var problems []Problem
	for _, card := range commanders {
		if !canLead(format, card) && !(hasTwo && card.isType("Background")) {
			params := apperr.Params{"card": card.title()}
			problems = append(problems, cardProblem("commander", "cannotLead", card, params))
		}
	}
	return problems
}

var creatureOutsideBattlefield = regexp.MustCompile(`isn't on the battlefield, it's a 1/1 \w+ creature`)

func canLead(format string, card Card) bool {
	if format == "paupercommander" {
		return card.isType("Creature") && card.PrintedAsUncommon
	}
	isCreature := card.isType("Creature") || creatureOutsideBattlefield.MatchString(card.Card.OracleText)
	isShip := (card.isType("Vehicle") || card.isType("Spacecraft")) && card.HasPower
	isWalker := format == "brawl" && isPlaneswalker(card)
	if card.isType("Legendary") && (isCreature || isShip || isWalker) {
		return true
	}
	return strings.Contains(card.Card.OracleText, "can be your commander.")
}

func checkOathbreakers(commanders []Card) []Problem {
	walkers, spells := filter(commanders, isPlaneswalker), filter(commanders, isInstantOrSorcery)
	var problems []Problem
	for _, card := range commanders {
		if !isPlaneswalker(card) && !isInstantOrSorcery(card) {
			params := apperr.Params{"card": card.title()}
			problems = append(problems, cardProblem("commander", "cannotBeOathbreaker", card, params))
		}
	}
	if len(walkers) == 0 {
		return append(problems, deckProblem("commander", "noOathbreaker", nil))
	}
	if len(walkers) > 2 {
		problems = append(problems, deckProblem("commander", "tooManyOathbreakers", nil))
	}
	if len(walkers) == 2 && !canPair(walkers[0], walkers[1]) {
		problems = append(problems, cannotPair(walkers[0], walkers[1]))
	}
	if len(spells) < len(walkers) {
		problems = append(problems, deckProblem("commander", "noSignatureSpell", nil))
	}
	if len(spells) > len(walkers) {
		problems = append(problems, deckProblem("commander", "tooManySignatureSpells", nil))
	}
	return problems
}

func cannotPair(first, second Card) Problem {
	params := apperr.Params{"first": first.title(), "second": second.title()}
	return cardProblem("commander", "cannotPair", second, params)
}

func canPair(first, second Card) bool {
	ofFirst, ofSecond := abilitiesOf(first), abilitiesOf(second)
	for _, ability := range ofFirst {
		isPartner := ability == "Partner" || strings.HasPrefix(ability, "Partner—")
		if isPartner && slices.Contains(ofSecond, ability) || ability == "Partner with "+second.title() {
			return true
		}
	}
	return canJoin(ofFirst, second) || canJoin(ofSecond, first)
}

func canJoin(abilities []string, other Card) bool {
	return slices.Contains(abilities, "Choose a Background") && other.isType("Background") ||
		slices.Contains(abilities, "Doctor's companion") && strings.HasSuffix(other.frontType(), "— Time Lord Doctor")
}

// abilitiesOf leaves out the explanations in brackets.
func abilitiesOf(card Card) []string {
	abilities := strings.Split(card.Card.OracleText, "\n")
	for index, ability := range abilities {
		name, _, _ := strings.Cut(ability, "(")
		abilities[index] = strings.TrimSpace(name)
	}
	return abilities
}

var rulebreakerAbility = regexp.MustCompile(`(?m)^Rulebreaker —.*`)

func (c Card) rulebreaker() string { return rulebreakerAbility.FindString(c.Card.OracleText) }

func checkIdentity(format string, commanders, played []Card) []Problem {
	leaders, leader := commanders, "Commander"
	if format == "oathbreaker" {
		leaders, leader = filter(commanders, isPlaneswalker), "Oathbreaker"
	}
	if len(leaders) == 0 {
		return nil
	}
	var rules, allowed []string
	for _, card := range leaders {
		rules = append(rules, card.rulebreaker())
		allowed = append(allowed, card.ColorIdentity...)
	}
	extraColors := func(card Card) []string {
		return slices.DeleteFunc(slices.Clone(card.ColorIdentity), func(color string) bool {
			return slices.Contains(allowed, color)
		})
	}
	outside := filter(played, func(card Card) bool {
		return len(extraColors(card)) > 0 &&
			!slices.ContainsFunc(rules, func(rule string) bool { return allowsAnyColor(rule, card) })
	})
	if slices.ContainsFunc(rules, func(rule string) bool {
		return strings.Contains(rule, "instant and sorcery cards in your deck can include one color")
	}) {
		outside = allowOneMoreColor(outside, extraColors, isInstantOrSorcery)
	}
	if format == "brawl" && len(allowed) == 0 {
		outside = allowOneMoreColor(outside, extraColors, Card.isBasicLand)
	}
	var problems []Problem
	for _, card := range outside {
		params := apperr.Params{"card": card.title(), "leader": leader, "colors": extraColors(card)}
		problems = append(problems, cardProblem("identity", "outsideIdentity", card, params))
	}
	return problems
}

var anyColorIdentity = regexp.MustCompile(
	`can have (.+?) cards(?: with mana value (\d+) or greater)? of any color identity`)

func allowsAnyColor(rule string, card Card) bool {
	if strings.Contains(rule, "any basic land cards") && card.isBasicLand() ||
		strings.Contains(rule, "any land cards") && card.isType("Land") {
		return true
	}
	match := anyColorIdentity.FindStringSubmatch(rule)
	if match == nil {
		return false
	}
	if minManaValue, _ := strconv.ParseFloat(match[2], 64); card.ManaValue < minManaValue {
		return false
	}
	return slices.ContainsFunc(strings.Split(match[1], " and "), func(kind string) bool {
		return !slices.ContainsFunc(strings.Split(kind, " "), func(word string) bool {
			return !card.isType(capitalized(word))
		})
	})
}

func capitalized(word string) string {
	if word == "" {
		return ""
	}
	return strings.ToUpper(word[:1]) + word[1:]
}

// allowOneMoreColor helps where the player may choose one color for some cards. The one that helps most cards is taken
// as chosen.
func allowOneMoreColor(outside []Card, extraColors func(Card) []string, applies func(Card) bool) []Card {
	isSingle := func(card Card) bool { return applies(card) && len(extraColors(card)) == 1 }
	var colors []string
	copies := map[string]int{}
	for _, card := range filter(outside, isSingle) {
		color := extraColors(card)[0]
		if copies[color] == 0 {
			colors = append(colors, color)
		}
		copies[color] += card.Quantity
	}
	if len(colors) == 0 {
		return outside
	}
	chosen := slices.MaxFunc(colors, func(a, b string) int { return copies[a] - copies[b] })
	return filter(outside, func(card Card) bool { return !isSingle(card) || extraColors(card)[0] != chosen })
}
