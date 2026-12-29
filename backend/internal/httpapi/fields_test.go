package httpapi

import (
	"encoding/json"
	"testing"
)

func TestField(t *testing.T) {
	type body struct {
		Text   field[string]  `json:"text"`
		Cover  field[*string] `json:"cover"`
		Number field[int]     `json:"number"`
	}
	for _, test := range []struct {
		text                   string
		isValid                bool
		hasText, hasCover, nil bool
	}{
		{`{}`, true, false, false, true},
		{`{"text": "", "cover": null}`, true, true, true, true},
		{`{"cover": "a"}`, true, false, true, false},
		{`{"text": null}`, false, false, false, true},
		{`{"text": 1}`, false, true, false, true},
		{`{"number": "1"}`, false, false, false, true},
		{`{"number": 1.5}`, false, false, false, true},
	} {
		var got body
		err := json.Unmarshal([]byte(test.text), &got)
		if (err == nil) != test.isValid || got.Text.isSet != test.hasText || got.Cover.isSet != test.hasCover ||
			(got.Cover.value == nil) != test.nil {
			t.Errorf("%s: got %+v, %v", test.text, got, err)
		}
	}
	missing := field[int]{}
	if missing.pointer() != nil || missing.or(3) != 3 || *(field[int]{value: 1, isSet: true}).pointer() != 1 {
		t.Error("a missing field is not told apart from one that was sent")
	}
}
