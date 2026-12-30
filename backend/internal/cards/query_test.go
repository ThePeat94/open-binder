package cards_test

import (
	"cmp"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
)

type queryExamples struct {
	Queries []struct {
		Query   string
		Terms   []any
		Problem map[string]any
	}
	Limits struct{ Terms, Depth int }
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

// brief writes a term as in the examples.
func brief(term cards.Term) any {
	minus := ""
	if term.IsNegated {
		minus = "-"
	}
	if term.Kind != "group" {
		return minus + string(term.Kind) + term.Operator + term.Value
	}
	alternatives := []any{}
	for _, terms := range term.Alternatives {
		alternatives = append(alternatives, briefly(terms))
	}
	return map[string]any{minus + "group": alternatives}
}

func briefly(terms []cards.Term) []any {
	all := []any{}
	for _, term := range terms {
		all = append(all, brief(term))
	}
	return all
}

func topLevel(query cards.Term) []cards.Term {
	switch len(query.Alternatives) {
	case 0:
		return nil
	case 1:
		return query.Alternatives[0]
	}
	return []cards.Term{query}
}

func TestParseQuery(t *testing.T) {
	for _, example := range readQueryExamples(t).Queries {
		query := cards.ParseQuery(example.Query)
		problem := query.Problem
		for _, term := range topLevel(query) {
			problem = cmp.Or(problem, term.Problem)
		}
		got, _ := json.Marshal(briefly(topLevel(query)))
		if want, _ := json.Marshal(example.Terms); string(got) != string(want) {
			t.Errorf("%q: got %s, want %s", example.Query, got, want)
		}
		got, _ = json.Marshal(problem)
		if want, _ := json.Marshal(example.Problem); string(got) != string(want) {
			t.Errorf("%q: got the problem %s, want %s", example.Query, got, want)
		}
	}
}

func TestParseQueryHasLimits(t *testing.T) {
	limits := readQueryExamples(t).Limits
	for part, limit := range map[string]int{"(": limits.Depth, "a ": limits.Terms} {
		if problem := cards.ParseQuery(strings.Repeat(part, limit)).Problem; problem != nil {
			t.Errorf("%d times %q: got %s", limit, part, problem.ID)
		}
		if problem := cards.ParseQuery(strings.Repeat(part, limit+1)).Problem; problem == nil || problem.ID != "tooManyTerms" {
			t.Errorf("%d times %q: got %v", limit+1, part, problem)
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
