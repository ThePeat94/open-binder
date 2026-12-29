package scan

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"
)

type fingerprintExamples struct {
	Pictures []struct {
		Width, Height int
		// Rectangles have a position, a size and a color. Later ones cover earlier ones.
		Rectangles [][7]int
		Hash       string
	}
	Files []struct {
		Name   string
		Base64 []byte
		Hash   string
	}
}

func readExamples(t *testing.T) fingerprintExamples {
	t.Helper()
	content, err := os.ReadFile("../../../shared/examples/fingerprints.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples fingerprintExamples
	if err := json.Unmarshal(content, &examples); err != nil {
		t.Fatal(err)
	}
	return examples
}

func TestHashIsTheSameAsInTheBrowser(t *testing.T) {
	examples := readExamples(t)
	for _, example := range examples.Pictures {
		t.Run(fmt.Sprintf("%dx%d", example.Width, example.Height), func(t *testing.T) {
			colors := func(x, y int) (red, green, blue uint8) {
				for _, area := range example.Rectangles {
					if x >= area[0] && y >= area[1] && x < area[0]+area[2] && y < area[1]+area[3] {
						red, green, blue = uint8(area[4]), uint8(area[5]), uint8(area[6])
					}
				}
				return red, green, blue
			}
			if got := hashOf(brightnessOf(example.Width, example.Height, colors)).String(); got != example.Hash {
				t.Errorf("got %s, want %s", got, example.Hash)
			}
		})
	}
	for _, example := range examples.Files {
		t.Run(example.Name, func(t *testing.T) {
			got, err := hashPicture(example.Base64)
			if err != nil || got.String() != example.Hash {
				t.Errorf("got %s, %v, want %s", got, err, example.Hash)
			}
		})
	}
}

func TestHashKeepsItsFormat(t *testing.T) {
	const text = "00000001800000020000000300000004000000050000000600000007fffffff8"
	hash, err := ParseHash(text)
	if err != nil {
		t.Fatal(err)
	}
	if hash.String() != text {
		t.Errorf("got %s, want %s", hash, text)
	}
	stored := hash.bytes()
	if got, want := fmt.Sprintf("%x", stored[:12]), "010000000200008003000000"; got != want {
		t.Errorf("stored %s, want %s", got, want)
	}
	if again, err := hashFromBytes(stored); err != nil || again != hash {
		t.Errorf("read %s, %v from the database, want %s", again, err, hash)
	}
	for _, broken := range []string{"", text[1:], "x" + text[1:]} {
		if _, err := ParseHash(broken); err == nil {
			t.Errorf("accepted %q", broken)
		}
	}
	if _, err := hashFromBytes(stored[1:]); err == nil {
		t.Error("accepted a stored hash that is too short")
	}
}
