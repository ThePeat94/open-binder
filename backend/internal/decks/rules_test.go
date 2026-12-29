package decks_test

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/decks"
)

func readExamples(t *testing.T, name string, examples any) {
	t.Helper()
	content, err := os.ReadFile("../../../shared/examples/" + name)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(content, examples); err != nil {
		t.Fatal(err)
	}
}

// exampleCard only names what differs from a plain card, in one object for both parts of a decks.Card.
type exampleCard decks.Card

func (c *exampleCard) UnmarshalJSON(content []byte) error {
	card := decks.Card{Section: decks.Main, Quantity: 1, ManaValue: 1, Legality: "legal"}
	card.Card = cards.Summary{ManaCost: "{1}", TypeLine: "Artifact"}
	if err := json.Unmarshal(content, &card); err != nil {
		return err
	}
	if err := json.Unmarshal(content, &card.Card); err != nil {
		return err
	}
	card.Card.OracleID = "oracle-" + card.Card.Name
	*c = exampleCard(card)
	return nil
}

func listOf(examples []exampleCard) []decks.Card {
	list := make([]decks.Card, len(examples))
	for index, example := range examples {
		list[index] = decks.Card(example)
	}
	return list
}

// assertJSON compares what the interface gets to see.
func assertJSON(t *testing.T, got any, want json.RawMessage) {
	t.Helper()
	encoded, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	var gotValue, wantValue any
	if err := json.Unmarshal(encoded, &gotValue); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(want, &wantValue); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(gotValue, wantValue) {
		t.Errorf("got  %s\nwant %s", encoded, want)
	}
}

func TestCheck(t *testing.T) {
	var examples struct {
		Checks []struct {
			Name, Format string
			Cards        []exampleCard
			Problems     json.RawMessage
		}
	}
	readExamples(t, "deckRules.json", &examples)
	for _, example := range examples.Checks {
		t.Run(example.Name, func(t *testing.T) {
			assertJSON(t, decks.Check(example.Format, listOf(example.Cards)), example.Problems)
		})
	}
}

func TestCopyLimit(t *testing.T) {
	var examples struct {
		CopyLimits []struct {
			Name, Format string
			Printings    []exampleCard
			Limit        *int
		}
	}
	readExamples(t, "deckRules.json", &examples)
	for _, example := range examples.CopyLimits {
		want := decks.Unlimited
		if example.Limit != nil {
			want = *example.Limit
		}
		if got := decks.CopyLimit(example.Format, listOf(example.Printings)); got != want {
			t.Errorf("%s: got %d, want %d", example.Name, got, want)
		}
	}
}
