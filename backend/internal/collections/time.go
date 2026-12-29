package collections

import "time"

// Time is written with milliseconds in JSON, also when they are zero.
type Time struct{ time.Time }

func (t Time) MarshalJSON() ([]byte, error) {
	return []byte(t.UTC().Format(`"2006-01-02T15:04:05.000Z"`)), nil
}

func (t *Time) Scan(value any) error {
	t.Time, _ = value.(time.Time)
	return nil
}
