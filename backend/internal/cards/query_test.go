package cards_test

import (
	"encoding/json"
	"os"
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
)

type queryExamples struct {
	Queries []struct {
		Query   string
		Terms   []string
		Problem map[string]any
	}
	Colors []struct {
		Value   string
		Letters *string
	}
	Rarities []struct {
		Value    string
		Rarities []string
	}
	Sets []struct {
		Value string
		Sets  []string
	}
	Formats []struct {
		Value  string
		Format *string
	}
}

func readQueryExamples(t *testing.T) queryExamples {
	t.Helper()
	content, err := os.ReadFile("../../../examples/queries.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples queryExamples
	if err := json.Unmarshal(content, &examples); err != nil {
		t.Fatal(err)
	}
	return examples
}

func TestParseQuery(t *testing.T) {
	for _, example := range readQueryExamples(t).Queries {
		terms := []string{}
		var problem *apperr.Message
		for _, term := range cards.ParseQuery(example.Query) {
			minus := ""
			if term.IsNegated {
				minus = "-"
			}
			terms = append(terms, minus+string(term.Kind)+term.Operator+term.Value)
			if problem == nil {
				problem = term.Problem
			}
		}
		if !slices.Equal(terms, example.Terms) {
			t.Errorf("%q: got %q, want %q", example.Query, terms, example.Terms)
		}
		got, _ := json.Marshal(problem)
		if want, _ := json.Marshal(example.Problem); string(got) != string(want) {
			t.Errorf("%q: got the problem %s, want %s", example.Query, got, want)
		}
	}
}

func TestParseValues(t *testing.T) {
	examples := readQueryExamples(t)
	for _, example := range examples.Colors {
		letters, ok := cards.ParseColors(example.Value)
		if ok != (example.Letters != nil) || ok && letters != *example.Letters {
			t.Errorf("the colors %q: got %q, %t", example.Value, letters, ok)
		}
	}
	for _, example := range examples.Rarities {
		rarities, ok := cards.ParseRarities(example.Value)
		if ok != (example.Rarities != nil) || !slices.Equal(rarities, example.Rarities) {
			t.Errorf("the rarities %q: got %q, %t", example.Value, rarities, ok)
		}
	}
	for _, example := range examples.Sets {
		if sets := cards.ParseSets(example.Value); !slices.Equal(sets, example.Sets) {
			t.Errorf("the sets %q: got %q", example.Value, sets)
		}
	}
	for _, example := range examples.Formats {
		format, ok := cards.ParseFormat(example.Value)
		if ok != (example.Format != nil) || ok && format != *example.Format {
			t.Errorf("the format %q: got %q, %t", example.Value, format, ok)
		}
	}
}
