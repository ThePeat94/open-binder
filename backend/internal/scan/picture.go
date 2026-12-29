package scan

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	_ "image/jpeg"

	_ "golang.org/x/image/webp"
)

const maxPixels = 1_000_000

// hashPicture reads a WebP or JPEG file with the picture of a whole card.
func hashPicture(file []byte) (Hash, error) {
	config, _, err := image.DecodeConfig(bytes.NewReader(file))
	if err != nil {
		return Hash{}, err
	}
	if config.Width*config.Height > maxPixels {
		return Hash{}, errors.New("the picture is too large")
	}
	picture, format, err := image.Decode(bytes.NewReader(file))
	if err != nil {
		return Hash{}, err
	}
	return hashOf(brightnessOf(config.Width, config.Height, colorsOf(picture, format))), nil
}

type colorAt func(x, y int) (red, green, blue uint8)

func brightnessOf(width, height int, colors colorAt) brightness {
	values := make([]float32, 0, width*height)
	for y := range height {
		for x := range width {
			red, green, blue := colors(x, y)
			// Without the conversions some processors round only once, which gives another value than in the browser.
			value := float64(float64(red)*0.299) + float64(float64(green)*0.587)
			values = append(values, float32(value+float64(float64(blue)*0.114)))
		}
	}
	return brightness{values, width, height}
}

func colorsOf(picture image.Image, format string) colorAt {
	switch picture := picture.(type) {
	case *image.NYCbCrA:
		return webpColors(&picture.YCbCr)
	case *image.YCbCr:
		if format == "webp" {
			return webpColors(picture)
		}
	}
	return func(x, y int) (uint8, uint8, uint8) {
		pixel := color.NRGBAModel.Convert(picture.At(x, y)).(color.NRGBA)
		return pixel.R, pixel.G, pixel.B
	}
}

// webpColors gives exactly the colors that libwebp and browsers show. The standard library reads the brightness of a WebP
// picture like that of a JPEG and does not blend the colors of neighbors, which changes up to 10 bits of a hash.
func webpColors(picture *image.YCbCr) colorAt {
	width, height := (picture.Rect.Dx()+1)/2, (picture.Rect.Dy()+1)/2
	blend := func(plane []uint8, x, y int) int {
		at := func(x, y int) int {
			return int(plane[min(max(y, 0), height-1)*picture.CStride+min(max(x, 0), width-1)])
		}
		ownX, ownY := x/2, y/2
		nextX, nextY := ownX+x%2*2-1, ownY+y%2*2-1
		return (9*at(ownX, ownY) + 3*at(nextX, ownY) + 3*at(ownX, nextY) + at(nextX, nextY) + 8) / 16
	}
	scale := func(value, factor int) int { return value * factor >> 8 }
	clip := func(value int) uint8 { return uint8(min(max(value>>6, 0), 255)) }
	return func(x, y int) (red, green, blue uint8) {
		light := scale(int(picture.Y[picture.YOffset(x, y)]), 19077)
		cb, cr := blend(picture.Cb, x, y), blend(picture.Cr, x, y)
		return clip(light + scale(cr, 26149) - 14234),
			clip(light - scale(cb, 6419) - scale(cr, 13320) + 8708),
			clip(light + scale(cb, 33050) - 17685)
	}
}
