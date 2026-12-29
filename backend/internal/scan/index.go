package scan

import (
	"cmp"
	"context"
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

func (a *Artworks) loadIndex(ctx context.Context) (*index, error) {
	a.indexLock.Lock()
	defer a.indexLock.Unlock()
	if a.index != nil {
		return a.index, nil
	}
	rows, err := a.db.Query(ctx, "SELECT illustration_id, look, hash FROM artwork_hashes ORDER BY illustration_id, look")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	loaded := &index{}
	for rows.Next() {
		var artwork Artwork
		var stored []byte
		if err := rows.Scan(&artwork.IllustrationID, &artwork.Look, &stored); err != nil {
			return nil, err
		}
		hash, err := hashFromBytes(stored)
		if err != nil {
			return nil, err
		}
		loaded.add(artwork, hash)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	a.index = loaded
	return loaded, nil
}

func (a *Artworks) save(ctx context.Context, batch []hashedArtwork) error {
	if len(batch) == 0 {
		return nil
	}
	illustrations, looks := make([]string, len(batch)), make([]string, len(batch))
	hashes := make([][]byte, len(batch))
	for number, artwork := range batch {
		illustrations[number], looks[number], hashes[number] = artwork.IllustrationID, artwork.Look, artwork.hash.bytes()
	}
	_, err := a.db.Exec(ctx, `
		INSERT INTO artwork_hashes (illustration_id, look, hash) SELECT * FROM unnest($1::text[], $2::text[], $3::bytea[])
		ON CONFLICT (illustration_id, look) DO UPDATE SET hash = excluded.hash`, illustrations, looks, hashes)
	if err != nil {
		return err
	}
	for _, artwork := range batch {
		a.index.add(artwork.Artwork, artwork.hash)
	}
	a.mu.Lock()
	a.running.hashed += len(batch)
	a.mu.Unlock()
	return nil
}
