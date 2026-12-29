package prices

import (
	"io"
	"maps"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

func TestReadCardPrices(t *testing.T) {
	const file = `{"meta": {"date": "x", "version": "{"}, "data": {
		"a{\"": {"paper": {"cardmarket": {"currency": "EUR"}}}, "b": {"mtgo": {"x": ["}", "\\\"]"]}},
		"c": {"paper": 5}, "d": {"paper": {"cardmarket": {"currency": "USD"}}}
	}}`
	want := map[string]string{`a{"`: "EUR", "b": "", "c": "", "d": "USD"}
	for name, reader := range map[string]io.Reader{
		"at once": strings.NewReader(file), "byte by byte": iotest.OneByteReader(strings.NewReader(file)),
	} {
		got := map[string]string{}
		err := readCardPrices(reader, func(uuid string, card cardPrices) error {
			got[uuid] = card.Paper.Cardmarket.Currency
			return nil
		})
		if err != nil || !maps.Equal(got, want) {
			t.Errorf("%s: got %v, %v", name, got, err)
		}
	}
}

func TestReadCardPricesOfBrokenFile(t *testing.T) {
	for file, want := range map[string]string{
		`{"meta": {}, "data": {"a": {}, "b": {`: "incompletePrices",
		`{"meta": {}, "data": {"a": {}`:         "incompletePrices",
		`{"meta": {}, "da`:                      "incompletePrices",
		``:                                      "incompletePrices",
		`{"data": [{"a": 1}]}`:                  "noEuroPrices",
	} {
		err := readCardPrices(strings.NewReader(file), func(string, cardPrices) error { return nil })
		if known, ok := apperr.As(err); !ok || known.Message.ID != want {
			t.Errorf("%s: got %v, want %s", file, err, want)
		}
	}
}

func TestInEuros(t *testing.T) {
	var card cardPrices
	card.Paper.Cardmarket.Currency = "EUR"
	card.Paper.Cardmarket.Retail = map[string]map[string]any{
		"normal": {"2026-12-20": 0.29, "2026-12-21": nil, "2026-12-22": "1", "2026-12-23": -1.0, "someday": 1.0},
	}
	prices, ok := card.inEuros()
	if want := (dailyPrices{20_807: 29}); !ok || !maps.Equal(prices[0], want) || len(prices[1]) != 0 {
		t.Errorf("got %v, want %v", prices, want)
	}
}
