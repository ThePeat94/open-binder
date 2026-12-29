package main

import (
	"strings"
	"testing"

	"rsc.io/qr"
)

func TestQRCodeIsReadableOnDarkAndLightTerminals(t *testing.T) {
	const text = "https://cards.example.com/#key=ABCDEFGH2345"
	code, err := qr.Encode(text, qr.M)
	if err != nil {
		t.Fatal(err)
	}
	drawn, err := qrCode(text)
	if err != nil {
		t.Fatal(err)
	}
	for number, line := range strings.Split(strings.TrimSuffix(drawn, "\n"), "\n") {
		content, hasColors := strings.CutPrefix(line, blackOnWhite)
		content, hasReset := strings.CutSuffix(content, resetColors)
		if !hasColors || !hasReset {
			t.Errorf("line %d depends on the colors of the terminal", number)
		}
		for column, block := range []rune(content) {
			x, y := column-quietZone, 2*number-quietZone
			if upper := strings.ContainsRune("█▀", block); upper != code.Black(x, y) {
				t.Errorf("wrong color at %d, %d", x, y)
			}
			if lower := strings.ContainsRune("█▄", block); lower != code.Black(x, y+1) {
				t.Errorf("wrong color at %d, %d", x, y+1)
			}
		}
		if width := len([]rune(content)); width != code.Size+2*quietZone {
			t.Errorf("line %d has %d columns", number, width)
		}
	}
}
