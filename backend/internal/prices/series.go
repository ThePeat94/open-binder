package prices

import (
	"encoding/binary"
	"math"
	"slices"
	"time"
)

const (
	secondsPerDay = 24 * 60 * 60
	noPrice       = -1
)

// change is what a card costs from this day on, in cents or noPrice. Days count from 1 January 1970.
type change struct{ day, cents int }

func toDay(moment time.Time) int { return int(moment.Unix() / secondsPerDay) }

func toDate(day int) string {
	return time.Unix(int64(day)*secondsPerDay, 0).UTC().Format(time.DateOnly)
}

func toCents(price *float64) int {
	if price == nil {
		return noPrice
	}
	return int(math.Round(*price * 100))
}

func toEuros(cents int) float64 { return float64(cents) / 100 }

// pack stores each change as two varints: days since the previous change and the difference in price. That takes about
// two bytes, while a table row per change would need sixteen.
func pack(changes []change) []byte {
	var packed []byte
	previous := change{0, noPrice}
	for _, next := range changes {
		packed = binary.AppendUvarint(packed, uint64(next.day-previous.day))
		difference := next.cents - previous.cents
		if difference < 0 {
			packed = binary.AppendUvarint(packed, uint64(-2*difference-1))
		} else {
			packed = binary.AppendUvarint(packed, uint64(2*difference))
		}
		previous = next
	}
	return packed
}

func unpack(packed []byte) []change {
	changes := make([]change, 0, len(packed)/2)
	next := change{0, noPrice}
	for len(packed) > 0 {
		days, length := binary.Uvarint(packed)
		packed = packed[max(length, 1):]
		difference, length := binary.Uvarint(packed)
		packed = packed[max(length, 0):]
		next.day += int(days)
		if difference%2 == 1 {
			next.cents -= int(difference+1) / 2
		} else {
			next.cents += int(difference / 2)
		}
		changes = append(changes, next)
	}
	return changes
}

// setPrice sets the price from a day on. Anything known for this day or later is dropped.
func setPrice(changes []change, day, cents int) []change {
	end := slices.IndexFunc(changes, func(change change) bool { return change.day >= day })
	if end >= 0 {
		changes = changes[:end]
	}
	if lastPrice(changes) == cents {
		return changes
	}
	return append(slices.Clip(changes), change{day, cents})
}

func lastPrice(changes []change) int {
	if len(changes) == 0 {
		return noPrice
	}
	return changes[len(changes)-1].cents
}

// pricesOn answers the price on each of the given days, which must be in ascending order.
func pricesOn(changes []change, days []int) []int {
	prices := make([]int, len(days))
	cents, next := noPrice, 0
	for index, day := range days {
		for ; next < len(changes) && changes[next].day <= day; next++ {
			cents = changes[next].cents
		}
		prices[index] = cents
	}
	return prices
}
