package prices

import (
	"encoding/hex"
	"slices"
	"testing"
	"time"
)

var changes = []change{{20_810, 5}, {20_811, 0}, {20_815, noPrice}, {21_400, 3_376_847}, {21_401, 1}}

func TestPack(t *testing.T) {
	packed := pack(changes)
	// Databases are full of these bytes, so they must never change.
	if want := "caa2010c01090401c904a09b9c03019b9b9c03"; hex.EncodeToString(packed) != want {
		t.Errorf("got %x, want %s", packed, want)
	}
	if got := unpack(packed); !slices.Equal(got, changes) {
		t.Errorf("got %v, want %v", got, changes)
	}
	if packed := pack(nil); packed != nil || len(unpack(packed)) != 0 {
		t.Errorf("got %v for no changes", packed)
	}
}

func TestPackNeedsTwoBytesForUsualChange(t *testing.T) {
	var daily []change
	for index := range 101 {
		daily = append(daily, change{20_810 + index, 200 + index%7})
	}
	if got := len(pack(daily)) - len(pack(daily[:1])); got != 200 {
		t.Errorf("100 changes need %d bytes", got)
	}
}

func TestSetPrice(t *testing.T) {
	start := []change{{10, 100}}
	twoDays := []change{{10, 100}, {11, 120}}
	for _, test := range []struct {
		name       string
		before     []change
		day, cents int
		want       []change
	}{
		{"the same price", start, 11, 100, start},
		{"no price any more", start, 11, noPrice, []change{{10, 100}, {11, noPrice}}},
		{"never a price", nil, 10, noPrice, nil},
		{"another price for the same day", twoDays, 11, 130, []change{{10, 100}, {11, 130}}},
		{"the old price for the same day", twoDays, 11, 100, start},
	} {
		if got := setPrice(test.before, test.day, test.cents); !slices.Equal(got, test.want) {
			t.Errorf("%s: got %v, want %v", test.name, got, test.want)
		}
	}
}

func TestPricesOn(t *testing.T) {
	got := pricesOn(changes, []int{20_809, 20_810, 20_812, 20_815, 21_399, 21_402})
	if want := []int{noPrice, 5, 0, noPrice, noPrice, 1}; !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestUnits(t *testing.T) {
	evening := time.Date(2026, 12, 23, 23, 30, 0, 0, time.UTC)
	if got := toDate(toDay(evening)); got != "2026-12-23" {
		t.Errorf("got %s", got)
	}
	if got := toCents(new(0.29)); got != 29 {
		t.Errorf("got %d cents", got)
	}
}
