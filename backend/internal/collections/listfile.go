package collections

import (
	"cmp"
	"maps"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/decktext"
)

const maxQuantity = 9999

type listRow struct {
	line   int
	text   string
	wanted cards.Wanted
	// copy is still without a card and a collection. Its quantity is -1 when the file has something else there.
	copy   Copy
	folder string
	// kind is what the app calls the folder: binder, list, deck …
	kind    string
	isProxy bool
	// addedAt is zero when the file does not say it.
	addedAt time.Time
}

type column int

const (
	quantityColumn column = iota
	nameColumn
	setColumn
	setNameColumn
	numberColumn
	finishColumn
	languageColumn
	conditionColumn
	scryfallIDColumn
	folderColumn
	kindColumn
	proxyColumn
	addedColumn
)

// columnNames are those of the apps in sources and of our own export, in lower case and with blanks for underscores.
var columnNames = map[column][]string{
	quantityColumn:   {"quantity", "count", "qty", "amount", "anzahl"},
	nameColumn:       {"name", "card name", "card", "karte"},
	setColumn:        {"set code", "edition code", "setcode", "set id", "set", "edition"},
	setNameColumn:    {"set name", "edition name", "setname", "set", "edition"},
	numberColumn:     {"collector number", "card number", "number"},
	finishColumn:     {"foil", "finish", "is foil", "printing", "extras", "variant"},
	languageColumn:   {"language", "lang", "sprache"},
	conditionColumn:  {"condition", "zustand"},
	scryfallIDColumn: {"scryfall id", "scryfallid"},
	folderColumn:     {"binder name", "folder name", "list name", "binder", "folder", "ordner"},
	kindColumn:       {"binder type", "list type"},
	proxyColumn:      {"proxy"},
	addedColumn:      {"added", "date added"},
}

// sources are known by columns that only this app writes. The first match counts.
var sources = []struct {
	app     string
	columns []string
}{
	{"ManaBox", []string{"manabox id"}},
	{"ManaBox", []string{"binder type"}},
	{"Sorted", []string{"list type", "list name"}},
	{"Dragon Shield", []string{"folder name", "trade quantity"}},
	{"Deckbox", []string{"tradelist count", "printing note"}},
	{"Moxfield", []string{"tradelist count", "last modified"}},
	{"Archidekt", []string{"edition code", "finish"}},
	{"Helvault", []string{"extras", "oracle id"}},
	{"Deckstats", []string{"card name", "is foil"}},
	{"MTGGoldfish", []string{"card", "set id", "variation"}},
	{"TCGplayer", []string{"simple name", "printing"}},
	{"TopDecked", []string{"setcode", "collector number"}},
}

var languages = withOwnNames(cards.Languages, map[string]string{
	"english": "en", "german": "de", "french": "fr", "italian": "it", "spanish": "es", "portuguese": "pt",
	"japanese": "ja", "korean": "ko", "russian": "ru", "chinese": "zhs", "chinese simplified": "zhs",
	"simplified chinese": "zhs", "chinese traditional": "zht", "traditional chinese": "zht", "sp": "es", "jp": "ja",
	"kr": "ko", "cs": "zhs", "cn": "zhs", "zh cn": "zhs", "ct": "zht", "tw": "zht", "zh tw": "zht",
})

// conditions are written without blanks, because some apps leave them out.
var conditions = withOwnNames(Conditions, map[string]string{
	"m": "mint", "mt": "mint", "nm": "near_mint", "nearmintorbetter": "near_mint",
	"good(lightlyplayed)": "light_played", "lp": "light_played", "lightlyplayed": "light_played",
	"slightlyplayed": "light_played", "sp": "light_played", "ex": "excellent", "gd": "good", "mp": "played",
	"moderatelyplayed": "played", "pl": "played", "hp": "poor", "heavilyplayed": "poor", "damaged": "poor", "d": "poor",
	"po": "poor",
})

func withOwnNames(values []string, names map[string]string) map[string]string {
	all := maps.Clone(names)
	for _, value := range values {
		all[strings.ReplaceAll(value, "_", "")] = value
	}
	return all
}

// readListFile reads the CSV files of many apps by the names of their columns, and everything else as one card per
// line. The source is empty when the columns do not show which app wrote the file.
func readListFile(text string) (source string, rows []listRow) {
	text = strings.ReplaceAll(text, "\x00", "")
	records := readCSV(text)
	if len(records) == 0 {
		return "", nil
	}
	header := make([]string, len(records[0].cells))
	for index, name := range records[0].cells {
		header[index] = strings.ReplaceAll(strings.ToLower(name), "_", " ")
	}
	columns := findColumns(header)
	if _, hasName := columns[nameColumn]; !hasName {
		if _, hasID := columns[scryfallIDColumn]; !hasID {
			return "", readLines(text)
		}
	}
	for _, known := range sources {
		if !slices.ContainsFunc(known.columns, func(name string) bool { return !slices.Contains(header, name) }) {
			source = known.app
			break
		}
	}
	rows = make([]listRow, len(records)-1)
	for index, record := range records[1:] {
		rows[index] = readRow(record, columns)
	}
	return source, rows
}

func findColumns(header []string) map[column]int {
	found := map[column]int{}
	for wanted, names := range columnNames {
		for _, name := range names {
			if index := slices.Index(header, name); index >= 0 {
				found[wanted] = index
				break
			}
		}
	}
	return found
}

func readRow(record csvRow, columns map[column]int) listRow {
	value := func(column column) string {
		if index, ok := columns[column]; ok && index < len(record.cells) {
			return record.cells[index]
		}
		return ""
	}
	copy := PlainCopy("")
	copy.Quantity = readQuantity(value(quantityColumn))
	copy.Finish = readFinish(value(finishColumn))
	language := strings.ReplaceAll(strings.ToLower(value(languageColumn)), "_", " ")
	copy.Language = cmp.Or(languages[language], copy.Language)
	condition := blanks.ReplaceAllString(strings.ToLower(value(conditionColumn)), "")
	copy.Condition = cmp.Or(conditions[condition], copy.Condition)
	filled := slices.DeleteFunc(slices.Clone(record.cells), func(cell string) bool { return cell == "" })
	return listRow{
		line: record.line,
		text: cmp.Or(value(nameColumn), value(scryfallIDColumn), strings.Join(filled, ", ")),
		wanted: cards.Wanted{
			Name: value(nameColumn), Set: value(setColumn), SetName: value(setNameColumn), Number: value(numberColumn),
			ScryfallID: value(scryfallIDColumn),
		},
		copy:    copy,
		folder:  value(folderColumn),
		kind:    strings.ToLower(value(kindColumn)),
		isProxy: isYes(value(proxyColumn)),
		addedAt: readDate(value(addedColumn)),
	}
}

func readLines(text string) []listRow {
	lines := decktext.Parse(text).Lines
	rows := make([]listRow, len(lines))
	for index, line := range lines {
		copy := PlainCopy("")
		copy.Quantity = line.Quantity
		copy.Finish = readFinish(strings.Trim(finishMark.FindString(line.Text), "*()"))
		rows[index] = listRow{
			line: line.Number, text: line.Text, copy: copy,
			wanted: cards.Wanted{Name: line.Name, FullName: line.FullName, Set: line.SetCode, Number: line.CollectorNumber},
		}
	}
	return rows
}

var (
	blanks     = regexp.MustCompile(`[\s_]`)
	finishMark = regexp.MustCompile(`(?i)\*(f|e)\*|\((foil|etched|f|e)\)`)
	noFoil     = regexp.MustCompile(`non-?\s?foil`)
)

func isYes(value string) bool {
	return slices.Contains([]string{"true", "yes", "1", "ja"}, strings.ToLower(value))
}

func readQuantity(value string) int {
	if value == "" {
		return 1
	}
	value = strings.TrimSpace(strings.TrimSuffix(strings.ToLower(value), "x"))
	if value == "" {
		return 0
	}
	quantity, err := strconv.ParseFloat(value, 64)
	if err != nil || quantity != math.Trunc(quantity) || quantity < 0 || quantity > maxQuantity {
		return -1
	}
	return int(quantity)
}

// dateLayouts are the usual ways to write ISO 8601. Go reads fractions of a second with all of them.
var dateLayouts = []string{
	time.RFC3339, "2006-01-02T15:04:05Z0700", "2006-01-02T15:04:05Z07", "2006-01-02T15:04:05", "2006-01-02T15:04Z07:00",
	"2006-01-02T15:04", time.DateOnly,
}

// firstCards is when the first cards of Magic were sold. An earlier date is a placeholder.
var firstCards = time.Date(1993, time.August, 5, 0, 0, 0, 0, time.UTC)

// readDate answers zero for a date that cannot be right. Without a time zone it is in UTC.
func readDate(value string) time.Time {
	value = strings.Replace(value, " ", "T", 1)
	for _, layout := range dateLayouts {
		date, err := time.Parse(layout, value)
		if err == nil && !date.Before(firstCards) && !date.After(time.Now()) {
			return date.UTC().Truncate(time.Millisecond)
		}
	}
	return time.Time{}
}

// readFinish knows that foils have many names, like "Surge Foil", but only one price.
func readFinish(value string) string {
	value = strings.ToLower(value)
	switch {
	case strings.Contains(value, "etched") || value == "e":
		return "etched"
	case noFoil.MatchString(value):
		return "nonfoil"
	case strings.Contains(value, "foil") || value == "f" || isYes(value):
		return "foil"
	}
	return "nonfoil"
}
