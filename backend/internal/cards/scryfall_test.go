package cards_test

import (
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
)

func fromScryfall(t *testing.T, change func(card *cards.ScryfallCard)) cards.Card {
	t.Helper()
	card, ok := cards.FromScryfall(cardtest.New(change))
	if !ok {
		t.Fatal("the card does not count as printed")
	}
	return card
}

func textOf(text *string) string {
	if text == nil {
		return "nothing"
	}
	return *text
}

func TestLook(t *testing.T) {
	for want, changes := range map[string][]func(card *cards.ScryfallCard){
		"old": {
			func(card *cards.ScryfallCard) { card.Frame = "1993" },
			func(card *cards.ScryfallCard) { card.Frame, card.Set = "1997", "dmr" },
		},
		"modern": {
			func(card *cards.ScryfallCard) { card.Frame = "2003" },
			func(card *cards.ScryfallCard) { card.Frame, card.FrameEffects = "2015", []string{"legendary"} },
		},
		"modern borderless fullart": {
			func(card *cards.ScryfallCard) {
				card.Frame, card.BorderColor, card.FullArt = "2015", "borderless", true
			},
		},
		"modern extended": {
			func(card *cards.ScryfallCard) { card.Frame, card.FrameEffects = "2015", []string{"extendedart"} },
		},
		"future": {func(card *cards.ScryfallCard) { card.Frame = "future" }},
	} {
		for _, change := range changes {
			if got := fromScryfall(t, change).Look; got != want {
				t.Errorf("got %q, want %q", got, want)
			}
		}
	}
}

func TestFrontOfCard(t *testing.T) {
	face := func(side string) cards.ScryfallFace {
		return cards.ScryfallFace{
			OracleID: "oracle", IllustrationID: side, Power: &side, Colors: []string{"U"}, CMC: new(2.0),
			ImageURIs: cards.ImageURIs{"thumb": side + "-thumb", "normal": side + "-normal", "large": side + "-large"},
		}
	}
	card := fromScryfall(t, func(card *cards.ScryfallCard) {
		card.ImageURIs, card.Colors, card.CMC = nil, nil, nil
		card.CardFaces = []cards.ScryfallFace{face("front"), face("back")}
	})
	if card.IllustrationID != "front" || card.OracleID != "oracle" || card.Colors != 2 || card.CMC != 2 {
		t.Errorf("got illustration %s, oracle ID %s, colors %d, mana value %v",
			card.IllustrationID, card.OracleID, card.Colors, card.CMC)
	}
	for want, got := range map[string]*string{
		"front": card.Power, "front-thumb": card.ImageThumb, "front-normal": card.ImageGrid,
		"front-large": card.ImageFront, "back-large": card.ImageBack,
	} {
		if textOf(got) != want {
			t.Errorf("got %s, want %s", textOf(got), want)
		}
	}
}

func TestThumb(t *testing.T) {
	for _, test := range []struct {
		status string
		images cards.ImageURIs
		want   string
	}{
		{"", cards.ImageURIs{"small": "small"}, "small"},
		{"placeholder", cards.ImageURIs{"thumb": "thumb"}, "nothing"},
		{"missing", cards.ImageURIs{"thumb": "thumb"}, "nothing"},
		{"lowres", cards.ImageURIs{"thumb": "thumb", "small": "small"}, "thumb"},
	} {
		card := fromScryfall(t, func(card *cards.ScryfallCard) {
			card.ImageStatus, card.ImageURIs = test.status, test.images
		})
		if got := textOf(card.ImageThumb); got != test.want {
			t.Errorf("%q: got %s, want %s", test.status, got, test.want)
		}
	}
}

func TestFlavorName(t *testing.T) {
	for _, test := range []struct {
		label  string
		change func(card *cards.ScryfallCard)
		want   string
	}{
		{"another name", func(card *cards.ScryfallCard) {
			card.Name, card.FlavorName = "Farseek", new("Newfound Adventure")
		}, "Newfound Adventure"},
		{"the name from the rules", func(card *cards.ScryfallCard) { card.Name = "Farseek" }, "nothing"},
		{"only different accents", func(card *cards.ScryfallCard) {
			card.Name, card.PrintedName = "Lim-Dûl", new("Lim-Dul")
		}, "nothing"},
		{"another name without a word from Scryfall", func(card *cards.ScryfallCard) {
			card.Name, card.PrintedName = "Farseek", new("Adventure")
		}, "Adventure"},
		{"a translated name", func(card *cards.ScryfallCard) {
			card.Name, card.Lang, card.PrintedName = "Farseek", "de", new("Weitsuche")
		}, "nothing"},
		{"another name on one side", func(card *cards.ScryfallCard) {
			card.Name = "A // B"
			card.CardFaces = []cards.ScryfallFace{{Name: "A", FlavorName: new("C")}, {Name: "B"}}
		}, "C // B"},
	} {
		if got := textOf(fromScryfall(t, test.change).FlavorName); got != test.want {
			t.Errorf("%s: got %s, want %s", test.label, got, test.want)
		}
	}
}

func TestIllustrationOfUnknownArt(t *testing.T) {
	card := fromScryfall(t, nil)
	if card.IllustrationID != card.ID {
		t.Errorf("got %s, want the ID of the card %s", card.IllustrationID, card.ID)
	}
}

func TestDigitalCard(t *testing.T) {
	digital := cardtest.New(func(card *cards.ScryfallCard) { card.Games = []string{"arena", "mtgo"} })
	if card, ok := cards.FromScryfall(digital); ok {
		t.Errorf("got %s, which was never printed", card.Name)
	}
}
