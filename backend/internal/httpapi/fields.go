package httpapi

import (
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"strings"
	"unicode/utf8"
)

// field is a part of a body that knows whether it was sent. It only accepts null when T is a pointer.
type field[T any] struct {
	value T
	isSet bool
}

func (f *field[T]) UnmarshalJSON(content []byte) error {
	if string(content) == "null" && reflect.TypeFor[T]().Kind() != reflect.Pointer {
		return errors.New("null is not allowed")
	}
	f.isSet = true
	return json.Unmarshal(content, &f.value)
}

func (f field[T]) or(fallback T) T {
	if f.isSet {
		return f.value
	}
	return fallback
}

// pointer answers nil for a field that was not sent.
func (f field[T]) pointer() *T {
	if f.isSet {
		return &f.value
	}
	return nil
}

// emptyForNull is for patches, where an empty text means none and nil means that nothing was sent.
func emptyForNull(text field[*string]) *string {
	if text.isSet && text.value == nil {
		return new("")
	}
	return text.value
}

func isOneOf(text field[string], allowed []string) bool {
	return !text.isSet || slices.Contains(allowed, text.value)
}

func isBetween(number field[int], smallest, largest int) bool {
	return !number.isSet || smallest <= number.value && number.value <= largest
}

// valuesOf is for lists, where null would otherwise count as an empty value.
func valuesOf[T any](fields []field[T]) []T {
	values := make([]T, len(fields))
	for index, field := range fields {
		values[index] = field.value
	}
	return values
}

// isText is false for what the database refuses.
func isText(text string) bool { return utf8.ValidString(text) && !strings.Contains(text, "\x00") }

// tidy trims what a person has typed, and answers whether its length is fine.
func tidy(text *string, least, most int) bool {
	*text = strings.TrimSpace(*text)
	length := utf8.RuneCountInString(*text)
	return least <= length && length <= most && isText(*text)
}
