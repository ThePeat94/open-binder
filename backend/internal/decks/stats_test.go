package decks_test

import (
	"encoding/json"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/decks"
)

func TestStats(t *testing.T) {
	var examples struct {
		Decks []struct {
			Name  string
			Cards []exampleCard
			Stats json.RawMessage
		}
		MainTypes map[string]string
	}
	readExamples(t, "deckStats.json", &examples)
	for _, example := range examples.Decks {
		t.Run(example.Name, func(t *testing.T) {
			assertJSON(t, decks.NewStats(listOf(example.Cards)), example.Stats)
		})
	}
	for typeLine, want := range examples.MainTypes {
		if got := decks.MainType(typeLine); got != want {
			t.Errorf("%s: got %s, want %s", typeLine, got, want)
		}
	}
}
