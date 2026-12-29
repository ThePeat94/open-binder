// Package cardtest makes cards for tests.
package cardtest

import (
	"context"
	"fmt"
	"sync/atomic"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

var counter atomic.Int64

// New answers a plain card with its own ID after change has filled in what matters for the test.
func New(change func(card *cards.ScryfallCard)) cards.ScryfallCard {
	number := counter.Add(1)
	id := fmt.Sprintf("00000000-0000-4000-8000-%012d", number)
	card := cards.ScryfallCard{
		ScryfallFace: cards.ScryfallFace{
			Name: fmt.Sprintf("Test Card %d", number), ManaCost: "{1}", CMC: new(1.0), TypeLine: "Artifact", Colors: []string{},
			ImageURIs: cards.ImageURIs{
				"grid":    "https://cards.scryfall.io/grid/" + id + ".webp",
				"display": "https://cards.scryfall.io/display/" + id + ".webp",
			},
		},
		ID: id, Layout: "normal", Lang: "en", Set: "tst", SetName: "Test Set", SetType: "expansion",
		CollectorNumber: fmt.Sprint(number), ReleasedAt: "2024-01-01", Rarity: "common", ColorIdentity: []string{},
		Finishes: []string{"nonfoil", "foil"}, Games: []string{"paper"}, Legalities: Legal("modern", "commander"),
	}
	if change != nil {
		change(&card)
	}
	if card.OracleID == "" && len(card.CardFaces) == 0 || card.OracleID == "" && card.CardFaces[0].OracleID == "" {
		card.OracleID = "oracle-" + card.Name
	}
	return card
}

// Named is a plain card with this name.
func Named(name string) cards.ScryfallCard {
	return New(func(card *cards.ScryfallCard) { card.Name = name })
}

// Prices takes pairs such as "eur", "0.89".
func Prices(pairs ...string) map[string]*string {
	prices := map[string]*string{}
	for index := 0; index < len(pairs); index += 2 {
		prices[pairs[index]] = &pairs[index+1]
	}
	return prices
}

func Legal(formats ...string) map[string]string {
	legalities := map[string]string{}
	for _, format := range formats {
		legalities[format] = "legal"
	}
	return legalities
}

// Insert stores the cards as if Scryfall had sent them.
func Insert(t testing.TB, db store.DB, added ...cards.ScryfallCard) {
	t.Helper()
	ctx := context.Background()
	rows := make([][]any, 0, len(added))
	for _, card := range added {
		row, ok := cards.FromScryfall(card)
		if !ok {
			t.Fatalf("%s is not a printed card", card.Name)
		}
		rows = append(rows, row.Values())
	}
	if _, err := db.CopyFrom(ctx, pgx.Identifier{"cards"}, cards.ColumnNames, pgx.CopyFromRows(rows)); err != nil {
		t.Fatal(err)
	}
	if err := cards.RefreshSetDays(ctx, db); err != nil {
		t.Fatal(err)
	}
}

// The places of the cards in Sample.
const (
	AlphaBolt = iota
	Bolt
	LimDul
	Elf
	Ring
	Delver
	Goblin
)

// Sample answers two printings of Lightning Bolt, some other cards and a token.
func Sample() []cards.ScryfallCard {
	bolt := func(card *cards.ScryfallCard) {
		card.Name, card.ManaCost, card.CMC, card.TypeLine = "Lightning Bolt", "{R}", new(1.0), "Instant"
		card.OracleText = "Lightning Bolt deals 3 damage to any target."
		card.Colors, card.ColorIdentity = []string{"R"}, []string{"R"}
		card.Legalities = Legal("modern", "legacy", "commander", "pauper")
		card.Artist = new("Christopher Moeller")
	}
	return []cards.ScryfallCard{
		AlphaBolt: New(func(card *cards.ScryfallCard) {
			bolt(card)
			card.Set, card.SetName, card.ReleasedAt = "lea", "Limited Edition Alpha", "1993-08-05"
			card.Prices = Prices("eur", "412.50")
		}),
		Bolt: New(func(card *cards.ScryfallCard) {
			bolt(card)
			card.Set, card.SetName, card.ReleasedAt = "clu", "Ravnica: Clue Edition", "2024-02-23"
			card.Rarity, card.Prices = "uncommon", Prices("eur", "0.89", "eur_foil", "1.40")
		}),
		LimDul: New(func(card *cards.ScryfallCard) {
			card.Name, card.ManaCost, card.CMC = "Lim-Dûl the Necromancer", "{5}{B}{B}", new(7.0)
			card.TypeLine = "Legendary Creature — Human Wizard"
			card.OracleText = "Whenever a creature an opponent controls dies, you may pay {1}{B}."
			card.Colors, card.ColorIdentity, card.Rarity = []string{"B"}, []string{"B"}, "mythic"
			card.Power, card.Toughness = new("4"), new("4")
			card.Set, card.SetName, card.ReleasedAt = "tsp", "Time Spiral", "2006-10-06"
			card.Prices = Prices("eur_foil", "6.20")
		}),
		Elf: New(func(card *cards.ScryfallCard) {
			card.Name, card.ManaCost, card.CMC = "Bloodbraid Elf", "{2}{R}{G}", new(4.0)
			card.TypeLine, card.OracleText = "Creature — Elf Berserker", "Haste\nCascade"
			card.Colors, card.ColorIdentity, card.Rarity = []string{"R", "G"}, []string{"R", "G"}, "uncommon"
			card.Power, card.Toughness = new("3"), new("2")
			card.Set, card.SetName, card.ReleasedAt = "arb", "Alara Reborn", "2009-04-30"
			card.Prices = Prices("eur", "0.35")
		}),
		Ring: New(func(card *cards.ScryfallCard) {
			card.Name, card.OracleText, card.Rarity = "Sol Ring", "{T}: Add {C}{C}.", "uncommon"
			card.Set, card.SetName, card.ReleasedAt = "blc", "Bloomburrow Commander", "2024-08-02"
			card.Legalities = map[string]string{"commander": "legal", "vintage": "restricted", "legacy": "banned"}
			card.Prices = Prices("eur", "1.10")
		}),
		Delver: New(func(card *cards.ScryfallCard) {
			card.Name, card.Layout = "Delver of Secrets // Insectile Aberration", "transform"
			card.TypeLine = "Creature — Human Wizard // Creature — Human Insect"
			card.ManaCost, card.Colors, card.ImageURIs = "", nil, nil
			card.ColorIdentity, card.Rarity = []string{"U"}, "uncommon"
			card.Set, card.SetName, card.ReleasedAt = "isd", "Innistrad", "2011-09-30"
			card.Legalities = Legal("modern", "legacy", "commander", "pauper")
			card.Prices = Prices("eur", "0.60", "eur_foil", "18.00")
			card.CardFaces = []cards.ScryfallFace{
				{
					Name: "Delver of Secrets", ManaCost: "{U}", TypeLine: "Creature — Human Wizard",
					OracleText: "At the beginning of your upkeep, look at the top card of your library.",
					Colors:     []string{"U"}, Power: new("1"), Toughness: new("1"),
					ImageURIs: cards.ImageURIs{
						"grid":    "https://cards.scryfall.io/grid/front.webp",
						"display": "https://cards.scryfall.io/display/front.webp",
					},
				},
				{
					Name: "Insectile Aberration", TypeLine: "Creature — Human Insect", OracleText: "Flying",
					Colors: []string{"U"}, Power: new("3"), Toughness: new("2"),
					ImageURIs: cards.ImageURIs{
						"grid":    "https://cards.scryfall.io/grid/back.webp",
						"display": "https://cards.scryfall.io/display/back.webp",
					},
				},
			}
		}),
		Goblin: New(func(card *cards.ScryfallCard) {
			card.Name, card.Layout, card.ManaCost, card.CMC = "Goblin", "token", "", new(0.0)
			card.TypeLine = "Token Creature — Goblin"
			card.Colors, card.ColorIdentity = []string{"R"}, []string{"R"}
			card.Power, card.Toughness = new("1"), new("1")
			card.Set, card.SetName, card.SetType, card.ReleasedAt = "tdom", "Dominaria Tokens", "token", "2018-04-27"
			card.Legalities, card.Prices = map[string]string{}, Prices("eur", "0.10")
		}),
	}
}
