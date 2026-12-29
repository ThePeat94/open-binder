package scan

import (
	"fmt"
	"math/rand/v2"
	"testing"
)

func randomHash(random *rand.Rand) Hash {
	return Hash{random.Uint64(), random.Uint64(), random.Uint64(), random.Uint64()}
}

func TestNearest(t *testing.T) {
	random := rand.New(rand.NewPCG(1, 1))
	var index index
	hashes := make([]Hash, 5)
	for number := range hashes {
		hashes[number] = randomHash(random)
		index.add(Artwork{fmt.Sprint(number), "modern"}, hashes[number])
	}
	almost := hashes[3]
	almost[2] ^= 0b10110
	similar := hashes[1]
	similar[3] ^= 0b1

	got := index.nearest([]Hash{almost, similar, hashes[3]}, 10, 10)
	want := []neighbor{{Artwork{"3", "modern"}, 0, 2}, {Artwork{"1", "modern"}, 1, 1}}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Errorf("got %v, want %v", got, want)
	}
	if got := index.nearest([]Hash{almost, similar}, 10, 1); fmt.Sprint(got) != fmt.Sprint(want[1:]) {
		t.Errorf("got %v with a limit, want only the closest one", got)
	}
	if got := index.nearest([]Hash{almost}, 2, 10); len(got) != 0 {
		t.Errorf("got %v farther away than allowed", got)
	}
}

func BenchmarkNearest(b *testing.B) {
	random := rand.New(rand.NewPCG(1, 1))
	var index index
	for range 50_000 {
		index.add(Artwork{}, randomHash(random))
	}
	hashes := make([]Hash, 64)
	for number := range hashes {
		hashes[number] = randomHash(random)
	}
	for b.Loop() {
		index.nearest(hashes, maxDistance, nearestArtworks)
	}
}
