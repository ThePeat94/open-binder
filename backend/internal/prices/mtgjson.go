package prices

import (
	"encoding/csv"
	"encoding/json"
	"errors"
	"io"
	"slices"
	"strings"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
)

const (
	pricesURL      = "https://mtgjson.com/api/v5/AllPrices.json.gz"
	identifiersURL = "https://mtgjson.com/api/v5/csv/cardIdentifiers.csv.gz"
)

// readScryfallIDs maps the MTGJSON uuid to the Scryfall ID. The faces of a double-faced card share one Scryfall ID.
func readScryfallIDs(file io.Reader) (map[string]string, error) {
	reader := csv.NewReader(file)
	reader.FieldsPerRecord, reader.LazyQuotes, reader.ReuseRecord = -1, true, true
	columns, err := reader.Read()
	if err != nil && err != io.EOF {
		return nil, err
	}
	uuid, scryfallID := slices.Index(columns, "uuid"), slices.Index(columns, "scryfallId")
	ids := map[string]string{}
	for uuid >= 0 && scryfallID >= 0 {
		cells, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		if len(cells) > max(uuid, scryfallID) && cells[uuid] != "" && cells[scryfallID] != "" {
			// A cell would keep the memory of its whole line.
			ids[strings.Clone(cells[uuid])] = strings.Clone(cells[scryfallID])
		}
	}
	if len(ids) == 0 {
		return nil, apperr.BadRequest("unknownCardList", nil)
	}
	return ids, nil
}

type cardPrices struct {
	Paper struct {
		Cardmarket struct {
			Currency string                    `json:"currency"`
			Retail   map[string]map[string]any `json:"retail"`
		} `json:"cardmarket"`
	} `json:"paper"`
}

// readCardPrices reads {"meta": {…}, "data": {"<uuid>": {…}, …}} card by card, because the whole file would need several
// gigabytes of memory.
func readCardPrices(file io.Reader, onCard func(uuid string, prices cardPrices) error) error {
	decoder := json.NewDecoder(file)
	err := readObject(decoder, func(key string) error {
		if key != "data" {
			return decoder.Decode(&json.RawMessage{})
		}
		return readObject(decoder, func(uuid string) error {
			var prices cardPrices
			err := decoder.Decode(&prices)
			if _, isOtherType := errors.AsType[*json.UnmarshalTypeError](err); err != nil && !isOtherType {
				return err
			}
			return onCard(uuid, prices)
		})
	})
	if _, isBroken := errors.AsType[*json.SyntaxError](err); isBroken || err == io.EOF || err == io.ErrUnexpectedEOF {
		return apperr.BadRequest("incompletePrices", nil)
	}
	return err
}

// readObject calls onKey with every key. It has to read the value.
func readObject(decoder *json.Decoder, onKey func(key string) error) error {
	start, err := decoder.Token()
	if err != nil {
		return err
	}
	if start != json.Delim('{') {
		return apperr.BadRequest("noEuroPrices", nil)
	}
	for decoder.More() {
		key, err := decoder.Token()
		if err != nil {
			return err
		}
		if err := onKey(key.(string)); err != nil {
			return err
		}
	}
	_, err = decoder.Token()
	return err
}

// dailyPrices are cents by day.
type dailyPrices map[int]int

var finishNames = map[string]string{"nonfoil": "normal", "foil": "foil", "etched": "etched"}

// inEuros answers the prices in the order of cards.Finishes, or false when there are none in euros.
func (c cardPrices) inEuros() ([3]dailyPrices, bool) {
	var prices [3]dailyPrices
	hasPrices := false
	if c.Paper.Cardmarket.Currency != "EUR" {
		return prices, false
	}
	for index, finish := range cards.Finishes {
		prices[index] = dailyPrices{}
		for date, price := range c.Paper.Cardmarket.Retail[finishNames[finish]] {
			euros, isNumber := price.(float64)
			moment, err := time.Parse(time.DateOnly, date)
			if isNumber && euros >= 0 && err == nil {
				prices[index][toDay(moment)] = toCents(&euros)
				hasPrices = true
			}
		}
	}
	return prices, hasPrices
}
