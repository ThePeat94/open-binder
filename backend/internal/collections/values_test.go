package collections_test

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/collections"
)

func TestValuesAreTheSameInTheInterface(t *testing.T) {
	var examples struct {
		Finishes, Languages, Conditions, CollectionColors, BinderSorts []string
		MaxPockets                                                     int
		NextColors                                                     []struct {
			Used []string
			Next string
		}
	}
	if err := json.Unmarshal(must(os.ReadFile("../../../examples/values.json")), &examples); err != nil {
		t.Fatal(err)
	}
	equal(t, cards.Finishes, examples.Finishes)
	equal(t, cards.Languages, examples.Languages)
	equal(t, collections.Conditions, examples.Conditions)
	equal(t, collections.Colors, examples.CollectionColors)
	equal(t, collections.EntrySorts, examples.BinderSorts)
	equal(t, collections.MaxPockets, examples.MaxPockets)

	for _, example := range examples.NextColors {
		b := newBox(t)
		for index, color := range example.Used {
			must(collections.Create(t.Context(), b.db, fmt.Sprint(index), color))
		}
		equal(t, must(collections.Create(t.Context(), b.db, "Next", "")).Color, example.Next)
	}
}
