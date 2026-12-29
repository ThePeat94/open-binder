package scan

import (
	"cmp"
	"math/bits"
	"slices"
	"sync"
)

// The first 64 bits are the most reliable ones. Unrelated pictures differ in about half of them.
const maxFirstDistance = 22

// Artwork is an illustration in a certain frame, which printings share.
type Artwork struct {
	IllustrationID string `db:"illustration_id"`
	Look           string `db:"look"`
}

type neighbor struct {
	Artwork
	distance int
	// hash is the position of the hash that fits best.
	hash int
}

// index holds the hashes of all artworks in memory.
type index struct {
	mu       sync.RWMutex
	artworks []Artwork
	hashes   []Hash
}

func (i *index) add(artwork Artwork, hash Hash) {
	i.mu.Lock()
	defer i.mu.Unlock()
	i.artworks = append(i.artworks, artwork)
	i.hashes = append(i.hashes, hash)
}

// nearest answers the artworks closest to any of the hashes, closest first.
func (i *index) nearest(hashes []Hash, maxDistance, limit int) []neighbor {
	i.mu.RLock()
	defer i.mu.RUnlock()
	var found []neighbor
	positions := map[int]int{}
	for number, hash := range hashes {
		for entry := range i.hashes {
			other := &i.hashes[entry]
			if bits.OnesCount64(hash[0]^other[0]) > maxFirstDistance {
				continue
			}
			distance := hash.distance(*other)
			if distance > maxDistance {
				continue
			}
			position, isKnown := positions[entry]
			if !isKnown {
				positions[entry] = len(found)
				found = append(found, neighbor{i.artworks[entry], distance, number})
			} else if distance < found[position].distance {
				found[position].distance, found[position].hash = distance, number
			}
		}
	}
	slices.SortStableFunc(found, func(a, b neighbor) int { return cmp.Compare(a.distance, b.distance) })
	return found[:min(limit, len(found))]
}
