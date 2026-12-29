package store_test

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/ThePeat94/open-binder/internal/store"
)

func TestTimesInJSONAreInUTCWithMilliseconds(t *testing.T) {
	berlin := time.FixedZone("Berlin", 3600)
	for want, moment := range map[string]time.Time{
		`"2020-01-01T00:00:00.000Z"`: time.Date(2020, time.January, 1, 1, 0, 0, 0, berlin),
		`"2020-01-01T00:00:00.120Z"`: time.Date(2020, time.January, 1, 0, 0, 0, 120_999_999, time.UTC),
	} {
		got, err := json.Marshal(store.Time{Time: moment})
		if err != nil || string(got) != want {
			t.Errorf("got %s and the error %v, want %s", got, err, want)
		}
	}
}
