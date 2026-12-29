package decktext_test

import (
	"cmp"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/decktext"
)

func TestParse(t *testing.T) {
	content, err := os.ReadFile("../../../shared/examples/deckText.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples []struct {
		Name     string
		Text     []string
		DeckName string
		Cards    []struct {
			Line                                     int
			Section                                  decktext.Section
			Quantity                                 int
			Name, SetCode, CollectorNumber, FullName string
		}
	}
	if err := json.Unmarshal(content, &examples); err != nil {
		t.Fatal(err)
	}
	for _, example := range examples {
		t.Run(example.Name, func(t *testing.T) {
			list := decktext.Parse(strings.Join(example.Text, "\n"))
			if list.Name != example.DeckName {
				t.Errorf("got the name %q, want %q", list.Name, example.DeckName)
			}
			if len(list.Lines) != len(example.Cards) {
				t.Fatalf("got %+v, want %+v", list.Lines, example.Cards)
			}
			for index, card := range example.Cards {
				want := decktext.Line{
					Number:  card.Line,
					Text:    strings.Trim(example.Text[card.Line-1], "\uFEFF\u00a0\r "),
					Section: card.Section,
					Card: decktext.Card{
						Quantity: card.Quantity, Name: card.Name, SetCode: card.SetCode, CollectorNumber: card.CollectorNumber,
						FullName: cmp.Or(card.FullName, card.Name),
					},
				}
				if list.Lines[index] != want {
					t.Errorf("got %+v, want %+v", list.Lines[index], want)
				}
			}
		})
	}
}
