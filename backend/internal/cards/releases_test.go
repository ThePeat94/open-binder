package cards_test

import (
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
)

func TestSaveSetsFindsTheTopmostParent(t *testing.T) {
	db := storetest.New(t)
	err := cards.SaveSets(t.Context(), db, []cards.ScryfallSet{
		{Code: "tfrc", Name: "Reality Fracture Commander Tokens", ParentSetCode: "frc"},
		{Code: "frc", Name: "Reality Fracture Commander", ParentSetCode: "fra"},
		{Code: "fra", Name: "Reality Fracture", ReleasedAt: new("2026-10-02")},
		{Code: "pxyz", Name: "Promos of an unknown set", ParentSetCode: "xyz"},
	})
	if err != nil {
		t.Fatal(err)
	}
	expectRows(t, db, allSets, "fra fra", "frc fra", "pxyz pxyz", "tfrc fra")
	expectRows(t, db, "SELECT released_at FROM sets ORDER BY code", "2026-10-02", "", "", "")
}
