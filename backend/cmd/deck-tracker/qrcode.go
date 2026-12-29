package main

import (
	"strings"

	"rsc.io/qr"
)

const (
	blackOnWhite = "\x1b[30;47m"
	resetColors  = "\x1b[0m"
	quietZone    = 2
)

// qrCode draws two rows of the code with every line of text. It sets both colors, because phones cannot read a code that
// is white on black.
func qrCode(text string) (string, error) {
	code, err := qr.Encode(text, qr.M)
	if err != nil {
		return "", err
	}
	var drawn strings.Builder
	for y := -quietZone; y < code.Size+quietZone; y += 2 {
		drawn.WriteString(blackOnWhite)
		for x := -quietZone; x < code.Size+quietZone; x++ {
			switch upper, lower := code.Black(x, y), code.Black(x, y+1); {
			case upper && lower:
				drawn.WriteRune('█')
			case upper:
				drawn.WriteRune('▀')
			case lower:
				drawn.WriteRune('▄')
			default:
				drawn.WriteRune(' ')
			}
		}
		drawn.WriteString(resetColors + "\n")
	}
	return drawn.String(), nil
}
