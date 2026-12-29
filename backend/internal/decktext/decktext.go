// Package decktext reads deck lists as people copy them from other apps.
package decktext

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

type Section string

const (
	Commander Section = "commander"
	Main      Section = "main"
	Side      Section = "side"
	Maybe     Section = "maybe"

	// These are headings, but no sections of a deck.
	companion Section = "companion"
	group     Section = "group"
	about     Section = "about"
)

const maxSideboard = 15

type List struct {
	// Name is empty when the list does not say how the deck is called.
	Name  string
	Lines []Line
}

type Line struct {
	Number  int
	Text    string
	Section Section
	Card
}

type Card struct {
	Quantity int
	Name     string
	// SetCode and CollectorNumber are empty when the line does not name a printing.
	SetCode         string
	CollectorNumber string
	// FullName is the name with everything behind it, because some names end in brackets themselves.
	FullName string
}

var headings = headingsByName(map[Section][]string{
	Commander: {"commander", "commanders", "kommandeur", "oathbreaker", "signature spell", "signature spells"},
	Main:      {"deck", "main", "mainboard", "main deck", "maindeck", "hauptdeck"},
	Side:      {"sideboard", "side", "sb"},
	Maybe:     {"maybeboard", "maybe", "considering", "vielleicht"},
	companion: {"companion", "gefährte"},
	about:     {"about"},
	group: {
		"creature", "creatures", "planeswalker", "planeswalkers", "instant", "instants", "sorcery", "sorceries",
		"artifact", "artifacts", "enchantment", "enchantments", "battle", "battles", "land", "lands", "spells",
		"kreaturen", "spontanzauber", "hexereien", "artefakte", "verzauberungen", "länder",
	},
})

func headingsByName(names map[Section][]string) map[string]Section {
	byName := map[string]Section{}
	for heading, names := range names {
		for _, name := range names {
			byName[name] = heading
		}
	}
	return byName
}

// Parse reads lists from Arena, Moxfield, MTGO (text and .dek), Archidekt, Deckstats, MTGGoldfish and plain text.
func Parse(text string) List {
	list := List{Lines: []Line{}}
	blocks := [][]Line{nil}
	add := func(line Line) { blocks[len(blocks)-1] = append(blocks[len(blocks)-1], line) }
	var companions []Line
	section := Main
	sectionIsUsed, afterAbout, hasHeadings := false, false, false

	for index, raw := range strings.Split(strings.TrimPrefix(text, "\uFEFF"), "\n") {
		content := strings.TrimFunc(raw, isSpace)
		if content == "" {
			blocks = append(blocks, nil)
			if sectionIsUsed && (section == Commander || section == companion) {
				section = Main
			}
			continue
		}
		wasAfterAbout := afterAbout
		afterAbout = false

		if heading, ok := readHeading(content); ok {
			hasHeadings = true
			switch heading {
			case about:
				afterAbout = true
			case group:
			default:
				section, sectionIsUsed = heading, false
			}
			continue
		}
		if name, ok := strings.CutPrefix(content, "Name "); ok && wasAfterAbout {
			list.Name = strings.TrimFunc(name, isSpace)
			continue
		}
		if strings.HasPrefix(content, "<") {
			hasHeadings = true
			if card, section, ok := readMTGO(content); ok {
				add(Line{Number: index + 1, Text: content, Section: section, Card: card})
			}
			continue
		}
		if strings.HasPrefix(content, "//") || strings.HasPrefix(content, "#") {
			continue
		}

		mark := sideboardMark.FindString(content)
		card, ownSection := readCard(content[len(mark):])
		line := Line{Number: index + 1, Text: content, Section: section, Card: card}
		hasHeadings = hasHeadings || mark != ""
		sectionIsUsed = true
		switch {
		case ownSection != "":
			line.Section = ownSection
		case mark != "":
			line.Section = Side
		case section == companion:
			line.Section = Side
			companions = append(companions, line)
			continue
		}
		add(line)
	}

	blocks = slices.DeleteFunc(blocks, func(block []Line) bool { return len(block) == 0 })
	if !hasHeadings && len(blocks) == 2 {
		splitAtBlankLine(blocks[0], blocks[1])
	}
	for _, block := range blocks {
		list.Lines = append(list.Lines, block...)
	}
	// Arena lists a companion twice, under its own heading and in the sideboard.
	for _, companion := range companions {
		if !slices.ContainsFunc(list.Lines, func(line Line) bool {
			return line.Section == Side && line.Name == companion.Name
		}) {
			list.Lines = append(list.Lines, companion)
		}
	}
	slices.SortFunc(list.Lines, func(a, b Line) int { return a.Number - b.Number })
	return list
}

func isSpace(letter rune) bool { return unicode.IsSpace(letter) || letter == '\uFEFF' }

var (
	headingMark   = regexp.MustCompile(`^(//|#+)\s*`)
	headingCount  = regexp.MustCompile(`(?i)\s*[:(\[]*\s*\d*\s*(cards|karten)?\s*[)\]]*\s*:?$`)
	sideboardMark = regexp.MustCompile(`(?i)^SB:\s*`)
)

func readHeading(content string) (Section, bool) {
	name := headingCount.ReplaceAllString(headingMark.ReplaceAllString(content, ""), "")
	heading, ok := headings[strings.ToLower(name)]
	return heading, ok
}

// splitAtBlankLine helps with MTGO, which separates the sideboard, or the commander, only by a blank line.
func splitAtBlankLine(main, rest []Line) {
	size, restSize := countCards(main), countCards(rest)
	section := Side
	if size+restSize == 100 && restSize <= 2 {
		section = Commander
	} else if size < 60 || restSize > maxSideboard {
		return
	}
	for index := range rest {
		rest[index].Section = section
	}
}

func countCards(lines []Line) int {
	count := 0
	for _, line := range lines {
		count += line.Quantity
	}
	return count
}

var (
	xmlAttribute = regexp.MustCompile(`\b(\w+)="([^"]*)"`)
	xmlEscapes   = strings.NewReplacer("&apos;", "'", "&quot;", `"`, "&amp;", "&")
)

func readMTGO(content string) (Card, Section, bool) {
	attributes := map[string]string{"Quantity": "1"}
	for _, match := range xmlAttribute.FindAllStringSubmatch(content, -1) {
		attributes[match[1]] = match[2]
	}
	name := xmlEscapes.Replace(attributes["Name"])
	if !strings.HasPrefix(content, "<Cards") || name == "" {
		return Card{}, "", false
	}
	section := Main
	if attributes["Sideboard"] == "true" {
		section = Side
	}
	quantity, _ := strconv.Atoi(attributes["Quantity"])
	return Card{Quantity: quantity, Name: name, FullName: name}, section, true
}

var (
	// "1 X (UST) 137" is one copy of the card X.
	quantityWithX = regexp.MustCompile(`(?i)^(\d{1,3})\s*[x×]\s+([^\s(].*)$`)
	quantityAlone = regexp.MustCompile(`^(\d{1,3})\s+(.+)$`)
	tags          = []*regexp.Regexp{
		regexp.MustCompile(`\s\^[^^]*\^\s*$`), regexp.MustCompile(`\s#.*$`), regexp.MustCompile(`\s\*\w+\*`),
	}
	lastBrackets = regexp.MustCompile(`\s\[([^\]]*)\]$`)
	setInCapital = regexp.MustCompile(`^[A-Z0-9]{3,6}$`)
	finish       = regexp.MustCompile(`(?i)\s\((foil|etched|f|e)\)`)
)

// readCard also answers the section when the line names one itself.
func readCard(entry string) (Card, Section) {
	entry = strings.Map(func(letter rune) rune {
		if isSpace(letter) {
			return ' '
		}
		return letter
	}, entry)
	card := Card{Quantity: 1, FullName: entry}
	counted := quantityWithX.FindStringSubmatch(entry)
	if counted == nil {
		counted = quantityAlone.FindStringSubmatch(entry)
	}
	if counted != nil {
		card.Quantity, _ = strconv.Atoi(counted[1])
		card.FullName = counted[2]
	}
	section := readOwnSection(card.FullName)
	for _, tag := range tags {
		card.FullName = tag.ReplaceAllString(card.FullName, "")
	}
	card.FullName = strings.TrimSpace(card.FullName)

	printed := card.FullName
	if brackets := lastBrackets.FindStringSubmatch(printed); brackets != nil && !setInCapital.MatchString(brackets[1]) {
		printed = strings.TrimSuffix(printed, brackets[0])
	}
	card.readPrinting(strings.TrimSpace(finish.ReplaceAllString(printed, "")))
	return card, section
}

var sectionMarks = []struct {
	section Section
	mark    *regexp.Regexp
}{
	{Commander, regexp.MustCompile(`(?i)\*CMDR\*|#.*!Commander|\[Commander\b`)},
	{Maybe, regexp.MustCompile(`(?i)\[Maybeboard\b`)},
	{Side, regexp.MustCompile(`(?i)\[Sideboard\b`)},
}

func readOwnSection(entry string) Section {
	for _, known := range sectionMarks {
		if known.mark.MatchString(entry) {
			return known.section
		}
	}
	return ""
}

var printings = []*regexp.Regexp{
	regexp.MustCompile(`^(?P<name>.+?)\s+\((?P<set>\w{3,6})\)(?:\s+(?P<number>\S+))?$`),
	regexp.MustCompile(`^\[(?P<set>\w{3,6})(?:#(?P<number>[^\]]+))?\]\s+(?P<name>.+)$`),
	regexp.MustCompile(`^(?P<name>.+?)\s+(?:<(?P<number>[^>]*)>\s+)?\[(?P<set>[A-Z0-9]{3,6})\]$`),
}

func (c *Card) readPrinting(entry string) {
	c.Name = entry
	for _, printing := range printings {
		if match := printing.FindStringSubmatch(entry); match != nil {
			c.Name = match[printing.SubexpIndex("name")]
			c.SetCode = strings.ToLower(match[printing.SubexpIndex("set")])
			c.CollectorNumber = match[printing.SubexpIndex("number")]
			return
		}
	}
}
