package scan

import (
	"cmp"
	"context"
	"math"
	"slices"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/metrics"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

const (
	// Unrelated pictures rarely come below 60 bits and never came below 46 in measurements (make measure).
	sureDistance = 46
	maxDistance  = 66
	// So much closer than any other card a sure result has to be.
	sureLead = 12
	// The same illustration in another frame is only a little farther away.
	sameLookSlack   = 10
	nearestArtworks = 24
	maxCandidates   = 5
)

type Confidence string

const (
	Sure Confidence = "sure"
	// Unsure means that the person has to decide.
	Unsure Confidence = "unsure"
	None   Confidence = "none"
)

type Result struct {
	Confidence Confidence   `json:"confidence"`
	Candidates []*Candidate `json:"candidates"`
}

type Candidate struct {
	OracleID string `json:"oracleId"`
	Name     string `json:"name"`
	// Distance is the number of bits that differ from the photo.
	Distance int `json:"distance"`
	// Hash is the position of the sent hash that fits best.
	Hash int `json:"hash"`
	// Printings are the ones with this picture, those that look like the photo first.
	Printings []*Printing `json:"printings"`
}

type Printing struct {
	cards.Summary
	Thumb      *string `json:"thumb"`
	Prices     Prices  `json:"prices"`
	ReleasedAt string  `json:"releasedAt"`
	// SameLook is false when the picture sits in a different frame than on the photo.
	SameLook bool `json:"sameLook"`
}

type Prices struct {
	Nonfoil *float64 `json:"nonfoil"`
	Foil    *float64 `json:"foil"`
	Etched  *float64 `json:"etched"`
}

type ownedCard struct {
	cards.Card
	Owned int `db:"owned"`
}

// Match finds the cards for hashes of the same photo with slightly different corners.
func (a *Artworks) Match(ctx context.Context, hashes []string) (Result, error) {
	parsed := make([]Hash, len(hashes))
	for number, text := range hashes {
		hash, err := ParseHash(text)
		if err != nil {
			return Result{}, apperr.InvalidInput()
		}
		parsed[number] = hash
	}
	index, err := a.loadIndex(ctx)
	if err != nil {
		return Result{}, err
	}
	result, err := findCards(ctx, a.db, index.nearest(parsed, maxDistance, nearestArtworks))
	if err == nil {
		distance := -1
		if len(result.Candidates) > 0 {
			distance = result.Candidates[0].Distance
		}
		metrics.Scan(string(result.Confidence), distance)
	}
	return result, err
}

// rate takes the distance of the closest card and that of the closest other card.
func rate(distance, other int) Confidence {
	switch {
	case distance > maxDistance:
		return None
	case distance <= sureDistance && other-distance >= sureLead:
		return Sure
	default:
		return Unsure
	}
}

func findCards(ctx context.Context, db store.DB, neighbors []neighbor) (Result, error) {
	printings, err := readPrintings(ctx, db, neighbors)
	if err != nil {
		return Result{}, err
	}
	candidates := []*Candidate{}
	type listing struct{ oracleID, illustrationID string }
	listed := map[listing]bool{}
	for _, near := range neighbors {
		withPicture := printings[near.IllustrationID]
		for _, sameLook := range groupByCard(withPicture, near.Look) {
			oracleID := sameLook[0].OracleID
			position := slices.IndexFunc(candidates, func(known *Candidate) bool { return known.OracleID == oracleID })
			if position < 0 {
				position = len(candidates)
				candidates = append(candidates, &Candidate{
					OracleID: oracleID, Name: sameLook[0].Name, Distance: near.distance, Hash: near.hash,
				})
			}
			candidate := candidates[position]
			if key := (listing{oracleID, near.IllustrationID}); !listed[key] {
				candidate.add(withPicture)
				listed[key] = true
			}
			if near.distance <= candidate.Distance+sameLookSlack {
				candidate.markSameLook(sameLook)
			}
		}
	}

	candidates = candidates[:min(maxCandidates, len(candidates))]
	distances := [2]int{math.MaxInt, math.MaxInt}
	for index, candidate := range candidates {
		slices.SortStableFunc(candidate.Printings, func(a, b *Printing) int {
			switch {
			case a.SameLook == b.SameLook:
				return 0
			case a.SameLook:
				return -1
			default:
				return 1
			}
		})
		if index < len(distances) {
			distances[index] = candidate.Distance
		}
	}
	return Result{Confidence: rate(distances[0], distances[1]), Candidates: candidates}, nil
}

// readPrintings answers the printings by illustration.
func readPrintings(ctx context.Context, db store.DB, neighbors []neighbor) (map[string][]ownedCard, error) {
	illustrations := make([]string, len(neighbors))
	for index, near := range neighbors {
		illustrations[index] = near.IllustrationID
	}
	rows, err := db.Query(ctx, `
		SELECT `+cards.Columns+`, coalesce(owned_prints.quantity, 0) AS owned
		FROM cards LEFT JOIN owned_prints ON owned_prints.card_id = cards.id
		WHERE illustration_id = ANY ($1) ORDER BY is_extra, released_at DESC, set_code, id`, illustrations)
	if err != nil {
		return nil, err
	}
	found, err := pgx.CollectRows(rows, pgx.RowToStructByName[ownedCard])
	if err != nil {
		return nil, err
	}
	printings := map[string][]ownedCard{}
	for _, card := range found {
		printings[card.IllustrationID] = append(printings[card.IllustrationID], card)
	}
	return printings, nil
}

// groupByCard only takes the printings with this look. Art cards and tokens reuse pictures of real cards. They only
// count when no real card looks like this.
func groupByCard(printings []ownedCard, look string) [][]ownedCard {
	hasReal := slices.ContainsFunc(printings, func(card ownedCard) bool { return card.Look == look && !card.IsExtra })
	var groups [][]ownedCard
	for _, card := range printings {
		if card.Look != look || hasReal && card.IsExtra {
			continue
		}
		position := slices.IndexFunc(groups, func(group []ownedCard) bool { return group[0].OracleID == card.OracleID })
		if position < 0 {
			groups = append(groups, []ownedCard{card})
		} else {
			groups[position] = append(groups[position], card)
		}
	}
	return groups
}

func (c *Candidate) add(printings []ownedCard) {
	for _, card := range printings {
		if card.OracleID != c.OracleID {
			continue
		}
		summary := card.Summary()
		summary.Owned = card.Owned
		c.Printings = append(c.Printings, &Printing{
			Summary: summary, Thumb: cmp.Or(card.ImageThumb, card.ImageGrid),
			Prices:     Prices{Nonfoil: card.EUR, Foil: card.EURFoil, Etched: card.EUREtched},
			ReleasedAt: card.ReleasedAt,
		})
	}
}

func (c *Candidate) markSameLook(printings []ownedCard) {
	for _, printing := range c.Printings {
		printing.SameLook = printing.SameLook ||
			slices.ContainsFunc(printings, func(card ownedCard) bool { return card.ID == printing.ID })
	}
}
