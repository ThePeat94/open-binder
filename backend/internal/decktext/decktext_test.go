package decktext_test

import (
	"cmp"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/decktext"
)

func TestParse(t *testing.T) {
	content, err := os.ReadFile("../../../examples/deckText.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples []struct {
		Name  string
		Text  []string
		Cards []struct {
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
			lines := decktext.Parse(strings.Join(example.Text, "\n"))
			if len(lines) != len(example.Cards) {
				t.Fatalf("got %+v, want %+v", lines, example.Cards)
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
				if lines[index] != want {
					t.Errorf("got %+v, want %+v", lines[index], want)
				}
			}
		})
	}
}
