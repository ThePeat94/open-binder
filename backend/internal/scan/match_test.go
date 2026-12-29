package scan

import (
	"slices"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
	"github.com/jackc/pgx/v5/pgxpool"
)

func named(name string) func(card *cards.ScryfallCard) {
	return func(card *cards.ScryfallCard) { card.Name = name }
}

// scanPhoto sends the photo of an unknown picture and one of the picture with this seed.
func scanPhoto(t *testing.T, db *pgxpool.Pool, seed int, added ...cards.ScryfallCard) Result {
	t.Helper()
	cardtest.Insert(t, db, added...)
	artworks := newArtworks(t, db, &fakePictures{})
	runToEnd(artworks)
	result, err := artworks.Match(t.Context(), []string{photoOf(t, 999), photoOf(t, seed)})
	if err != nil {
		t.Fatal(err)
	}
	return result.(Result)
}

func namesOf(result Result) []string {
	names := make([]string, len(result.Candidates))
	for index, candidate := range result.Candidates {
		names[index] = candidate.Name
	}
	slices.Sort(names)
	return names
}

func TestMatchListsPrintingsWithTheMatchingFrameFirst(t *testing.T) {
	db := storetest.New(t)
	fromNew := cardWithPicture(1, func(card *cards.ScryfallCard) {
		card.Name, card.Set, card.ReleasedAt, card.Prices = "Bolt", "new", "2020-01-01", cardtest.Prices("eur", "1.50")
	})
	fromOld := cardWithPicture(1, func(card *cards.ScryfallCard) {
		card.Name, card.Set, card.ReleasedAt, card.Frame = "Bolt", "old", "2024-01-01", "1997"
		card.ImageURIs = cards.ImageURIs{"thumb": thumb(5)}
	})
	cardtest.Insert(t, db, fromNew)
	if _, err := db.Exec(t.Context(), `
		INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (0, $1, 'nonfoil', 'en', 'NM', 3)`, fromNew.ID); err != nil {
		t.Fatal(err)
	}
	result := scanPhoto(t, db, 1, fromOld, cardWithPicture(2, named("Ring")))
	if result.Confidence != Sure || len(result.Candidates) != 1 {
		t.Fatalf("got %+v", result)
	}
	bolt := result.Candidates[0]
	if bolt.Name != "Bolt" || bolt.Hash != 1 || len(bolt.Printings) != 2 {
		t.Fatalf("got %+v", bolt)
	}
	first, second := bolt.Printings[0], bolt.Printings[1]
	if first.SetCode != "new" || !first.SameLook || first.Owned != 3 || *first.Thumb != thumb(1) {
		t.Errorf("got %+v first", first)
	}
	if first.Prices.Nonfoil == nil || *first.Prices.Nonfoil != 1.5 || first.Prices.Foil != nil {
		t.Errorf("got the prices %+v", first.Prices)
	}
	if second.SetCode != "old" || second.SameLook || second.Owned != 0 {
		t.Errorf("got %+v second", second)
	}
}

func TestMatchDoesNotDecideBetweenCards(t *testing.T) {
	twin := cardWithPicture(4, func(card *cards.ScryfallCard) {
		card.Name, card.ImageURIs = "Twin", cards.ImageURIs{"thumb": thumb(1)}
	})
	for name, other := range map[string]cards.ScryfallCard{
		"with the same picture":      twin,
		"with the same illustration": cardWithPicture(1, named("Twin")),
	} {
		t.Run(name, func(t *testing.T) {
			result := scanPhoto(t, storetest.New(t), 1, cardWithPicture(1, named("Bolt")), other)
			if names := namesOf(result); result.Confidence != Unsure || !slices.Equal(names, []string{"Bolt", "Twin"}) {
				t.Fatalf("got %s for %v", result.Confidence, names)
			}
			for _, candidate := range result.Candidates {
				if len(candidate.Printings) != 1 {
					t.Errorf("got %d printings of %s", len(candidate.Printings), candidate.Name)
				}
			}
		})
	}
}

func TestMatchPrefersTheRealCardToAnArtCard(t *testing.T) {
	artCard := cardWithPicture(1, func(card *cards.ScryfallCard) {
		card.Name, card.Layout, card.ReleasedAt = "Bolt // Bolt", "art_series", "2025-01-01"
	})
	result := scanPhoto(t, storetest.New(t), 1, artCard, cardWithPicture(1, named("Bolt")))
	if names := namesOf(result); result.Confidence != Sure || !slices.Equal(names, []string{"Bolt"}) {
		t.Fatalf("got %s for %v", result.Confidence, names)
	}
	if printings := result.Candidates[0].Printings; len(printings) != 1 || !printings[0].SameLook {
		t.Errorf("got %+v", printings)
	}
}

func TestMatchFindsNothingForAnUnknownPicture(t *testing.T) {
	result := scanPhoto(t, storetest.New(t), 3, cardWithPicture(1, nil), cardWithPicture(2, nil))
	if result.Confidence != None || result.Candidates == nil || len(result.Candidates) != 0 {
		t.Errorf("got %+v", result)
	}
}

func TestRate(t *testing.T) {
	for _, test := range []struct {
		distance, other int
		want            Confidence
	}{
		{0, 256, Sure}, {46, 58, Sure}, {46, 57, Unsure}, {47, 256, Unsure}, {66, 256, Unsure}, {67, 256, None},
	} {
		if got := rate(test.distance, test.other); got != test.want {
			t.Errorf("rate(%d, %d) = %s, want %s", test.distance, test.other, got, test.want)
		}
	}
}
