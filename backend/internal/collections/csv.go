package collections

import (
	"context"
	"regexp"
	"strconv"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type csvRow struct {
	line  int
	cells []string
}

var separatorLine = regexp.MustCompile(`(?i)^"?sep=[^\r\n]*\r?\n`)

// readCSV is more forgiving than encoding/csv, because people also bring files that other programs have changed.
func readCSV(text string) []csvRow {
	text = strings.TrimPrefix(text, "\uFEFF")
	line := 1
	if first := separatorLine.FindString(text); first != "" {
		text, line = text[len(first):], 2
	}
	header, _, _ := strings.Cut(text, "\n")
	separator := byte(',')
	for _, candidate := range []byte{';', '\t'} {
		if strings.Count(header, string(candidate)) > strings.Count(header, ",") {
			separator = candidate
			break
		}
	}

	var rows []csvRow
	var cells []string
	var cell strings.Builder
	startLine, isQuoted, isEmpty := line, false, true
	endCell := func() {
		value := strings.TrimSpace(cell.String())
		isEmpty = isEmpty && value == ""
		cells = append(cells, value)
		cell.Reset()
	}
	endRow := func() {
		endCell()
		if !isEmpty {
			rows = append(rows, csvRow{startLine, cells})
		}
		cells, isEmpty = nil, true
	}
	for index := 0; index < len(text); index++ {
		char := text[index]
		if char == '\n' {
			line++
		}
		switch {
		case isQuoted && char == '"' && index+1 < len(text) && text[index+1] == '"':
			cell.WriteByte('"')
			index++
		case char == '"':
			isQuoted = !isQuoted
		case isQuoted:
			cell.WriteByte(char)
		case char == separator:
			endCell()
		case char == '\n':
			endRow()
			startLine = line
		case char != '\r':
			cell.WriteByte(char)
		}
	}
	endRow()
	return rows
}

const exportHeader = "Quantity,Name,Set code,Collector number,Foil,Language,Condition,Scryfall ID\r\n"

// ExportCSV answers one collection, or all of them, in a format that other apps can read.
func ExportCSV(ctx context.Context, db store.DB, collection *int) (string, error) {
	rows, err := db.Query(ctx, `
		SELECT entries.quantity, cards.name, upper(cards.set_code), cards.collector_number,
		  CASE entries.finish WHEN 'nonfoil' THEN '' ELSE entries.finish END, entries.language, entries.condition, cards.id
		FROM entries JOIN cards ON cards.id = entries.card_id
		WHERE $1::integer IS NULL OR entries.collection_id = $1
		ORDER BY cards.search_name, cards.set_code, entries.id`, collection)
	if err != nil {
		return "", err
	}
	var file strings.Builder
	file.WriteString(exportHeader)
	var quantity int
	texts := make([]string, 7)
	targets := []any{&quantity}
	for index := range texts {
		targets = append(targets, &texts[index])
	}
	_, err = pgx.ForEachRow(rows, targets, func() error {
		file.WriteString(strconv.Itoa(quantity))
		for _, text := range texts {
			file.WriteByte(',')
			file.WriteString(csvCell(text))
		}
		file.WriteString("\r\n")
		return nil
	})
	return file.String(), err
}

func csvCell(text string) string {
	if strings.ContainsAny(text, "\",\r\n") {
		return `"` + strings.ReplaceAll(text, `"`, `""`) + `"`
	}
	return text
}
