package scan

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"io"
	"math/rand/v2"
	"net/http"
	"path"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
)

// paint draws a made-up picture. Light is the share of its brightness that is left, as on a photo in a dark room.
func paint(seed int, light float64) []byte {
	random := rand.New(rand.NewPCG(uint64(seed), 0))
	picture := image.NewRGBA(image.Rect(0, 0, 146, 204))
	shade := func() uint8 { return uint8(float64(random.IntN(256)) * light) }
	for range 40 {
		corner := image.Pt(random.IntN(146), random.IntN(204))
		area := image.Rectangle{Min: corner, Max: corner.Add(image.Pt(10+random.IntN(60), 10+random.IntN(60)))}
		draw.Draw(picture, area, image.NewUniform(color.RGBA{shade(), shade(), shade(), 255}), image.Point{}, draw.Src)
	}
	var file bytes.Buffer
	if err := jpeg.Encode(&file, picture, nil); err != nil {
		panic(err)
	}
	return file.Bytes()
}

func photoOf(t *testing.T, seed int) string {
	t.Helper()
	hash, err := hashPicture(paint(seed, 0.7))
	if err != nil {
		t.Fatal(err)
	}
	return hash.String()
}

func thumb(seed int) string { return fmt.Sprintf("https://cards.scryfall.io/thumb/%d.webp", seed) }

func cardWithPicture(seed int, change func(card *cards.ScryfallCard)) cards.ScryfallCard {
	return cardtest.New(func(card *cards.ScryfallCard) {
		card.IllustrationID, card.ImageURIs = fmt.Sprintf("art-%d", seed), cards.ImageURIs{"thumb": thumb(seed)}
		card.Frame = "2015"
		if change != nil {
			change(card)
		}
	})
}

// fakePictures answers with a made-up picture for every thumb, or with the given status.
type fakePictures struct {
	mu     sync.Mutex
	broken map[string][]int
	asked  []string
}

func (f *fakePictures) RoundTrip(request *http.Request) (*http.Response, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	address := request.URL.String()
	f.asked = append(f.asked, address)
	response := &http.Response{StatusCode: http.StatusOK, Header: http.Header{}, Request: request}
	if statuses := f.broken[address]; len(statuses) > 0 {
		response.StatusCode, f.broken[address] = statuses[0], statuses[1:]
	}
	var file []byte
	switch {
	case response.StatusCode == http.StatusOK:
		seed, err := strconv.Atoi(strings.TrimSuffix(path.Base(address), ".webp"))
		if err != nil {
			return nil, err
		}
		file = paint(seed, 1)
	case response.StatusCode < http.StatusBadRequest:
		response.Header.Set("Location", thumb(1))
	}
	response.Body = io.NopCloser(bytes.NewReader(file))
	return response, nil
}
