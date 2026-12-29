// Package scan recognizes cards by their picture.
package scan

import (
	"cmp"
	"encoding/binary"
	"fmt"
	"math"
	"math/bits"
	"slices"
	"strconv"
)

const (
	gridSize = 32
	samples  = 3
	hashBits = 256
)

// The illustration on every regular frame since 1993, as parts of the card, away from title, frame and text box.
const (
	artworkLeft   = 0.13
	artworkTop    = 0.13
	artworkRight  = 0.87
	artworkBottom = 0.52
)

// Hash is the fingerprint of a picture. Browsers compute it as well, so both have to follow frontend/src/shared/scan/hash.ts.
type Hash [hashBits / 64]uint64

// ParseHash reads what String writes: 8 numbers of 32 bits in hexadecimal digits.
func ParseHash(text string) (Hash, error) {
	var hash Hash
	if len(text) != hashBits/4 {
		return hash, fmt.Errorf("a hash has %d digits, not %d", hashBits/4, len(text))
	}
	for index := range hashBits / 32 {
		word, err := strconv.ParseUint(text[index*8:index*8+8], 16, 32)
		if err != nil {
			return hash, err
		}
		hash[index/2] |= word << (index % 2 * 32)
	}
	return hash, nil
}

func (h Hash) String() string {
	text := ""
	for _, word := range h {
		text += fmt.Sprintf("%08x%08x", uint32(word), word>>32)
	}
	return text
}

func hashFromBytes(stored []byte) (Hash, error) {
	var hash Hash
	if len(stored) != hashBits/8 {
		return hash, fmt.Errorf("a stored hash has %d bytes, not %d", hashBits/8, len(stored))
	}
	for index := range hash {
		hash[index] = binary.LittleEndian.Uint64(stored[index*8:])
	}
	return hash, nil
}

func (h Hash) bytes() []byte {
	stored := make([]byte, 0, hashBits/8)
	for _, word := range h {
		stored = binary.LittleEndian.AppendUint64(stored, word)
	}
	return stored
}

// distance is 0 for the same picture and around 128 for unrelated ones.
func (h Hash) distance(other Hash) int {
	sum := 0
	for index, word := range h {
		sum += bits.OnesCount64(word ^ other[index])
	}
	return sum
}

// brightness has one value from 0 to 255 for every pixel, row by row.
type brightness struct {
	values        []float32
	width, height int
}

type frequency struct{ x, y int }

var (
	frequencies = lowestFrequencies()
	cosines     = cosineTable()
)

// lowestFrequencies survive blur and small shifts best. The first one is left out, because it is only how bright the
// whole picture is.
func lowestFrequencies() []frequency {
	all := make([]frequency, 0, gridSize*gridSize)
	for y := range gridSize {
		for x := range gridSize {
			all = append(all, frequency{x, y})
		}
	}
	slices.SortFunc(all, func(a, b frequency) int {
		return cmp.Or(cmp.Compare(a.x*a.x+a.y*a.y, b.x*b.x+b.y*b.y), cmp.Compare(a.x, b.x))
	})
	return all[1 : hashBits+1]
}

func cosineTable() (table [gridSize][gridSize]float32) {
	for frequency := range table {
		for index := range gridSize {
			angle := math.Pi * float64(frequency) * (float64(index) + 0.5) / gridSize
			table[frequency][index] = float32(math.Cos(angle))
		}
	}
	return table
}

// hashOf tells for each frequency whether the picture of a whole card has it with a positive or a negative sign.
func hashOf(picture brightness) Hash {
	grid := sampleGrid(picture)
	var rows [gridSize][gridSize]float32
	for frequency := range rows {
		for y := range gridSize {
			rows[frequency][y] = correlate(&grid[y], &cosines[frequency])
		}
	}
	var hash Hash
	for bit, frequency := range frequencies {
		if correlate(&rows[frequency.x], &cosines[frequency.y]) > 0 {
			hash[bit/64] |= 1 << (bit % 64)
		}
	}
	return hash
}

func correlate(values, cosine *[gridSize]float32) float32 {
	sum := 0.0
	for index, value := range values {
		sum += float64(value) * float64(cosine[index])
	}
	return float32(sum)
}

func sampleGrid(picture brightness) (grid [gridSize][gridSize]float32) {
	columns := samplePositions(picture.width, artworkLeft, artworkRight)
	lines := samplePositions(picture.height, artworkTop, artworkBottom)
	for index, line := range lines {
		row := picture.values[line*picture.width:]
		for x := range gridSize {
			sum := 0.0
			for _, column := range columns[x*samples : (x+1)*samples] {
				sum += float64(row[column])
			}
			cell := &grid[index/samples][x]
			*cell = float32(float64(*cell) + sum)
		}
	}
	return grid
}

func samplePositions(size int, from, to float64) (positions [gridSize * samples]int) {
	for index := range positions {
		part := (float64(index) + 0.5) / float64(len(positions))
		positions[index] = int((from + (to-from)*part) * float64(size))
	}
	return positions
}
