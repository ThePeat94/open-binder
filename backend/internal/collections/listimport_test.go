package collections_test

import (
	"fmt"
	"strings"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/collections"
)

const manaBoxHeader = "Binder Name,Binder Type,Name,Set code,Set name,Collector number,Foil,Rarity,Quantity," +
	"ManaBox ID,Scryfall ID,Purchase price,Misprint,Altered,Signed,Condition,Language,Proxy,Purchase price currency,Added"

type manaBoxRow struct {
	binder   string
	kind     string
	cardID   string
	quantity int
	isProxy  bool
}

func manaBox(rows ...manaBoxRow) string {
	lines := []string{manaBoxHeader}
	for _, row := range rows {
		lines = append(lines, fmt.Sprintf(
			"%s,%s,x,XXX,x,1,normal,rare,%d,1,%s,0.12,false,false,false,near_mint,de,%t,EUR,2025-12-27T23:37:19.215Z",
			row.binder, row.kind, row.quantity, row.cardID, row.isProxy))
	}
	return strings.Join(lines, "\n")
}

func onlyMissing(text string) collections.ListInput {
	return collections.ListInput{Text: text, OnlyMissing: true}
}

func into(collection string, text string) collections.ListInput {
	return collections.ListInput{Text: text, OnlyMissing: true, To: &collections.Target{Name: collection}}
}

func (b *box) preview(input collections.ListInput) *collections.ListPreview {
	b.t.Helper()
	return must(collections.PreviewList(b.t.Context(), b.db, input))
}

func (b *box) importList(input collections.ListInput) *collections.ListResult {
	b.t.Helper()
	return must(collections.ImportList(b.t.Context(), b.db, input))
}

// inventory describes all entries, for example "2 clu foil de near_mint".
func (b *box) inventory(collection int) []string {
	b.t.Helper()
	return b.texts(`
		SELECT concat_ws(' ', quantity, set_code, finish, language, condition)
		FROM entries JOIN cards ON cards.id = card_id WHERE collection_id = $1 ORDER BY search_name`, collection)
}

func TestImportFilesOfOtherApps(t *testing.T) {
	const set = "Ravnica: Clue Edition"
	for _, test := range []struct{ app, file, want string }{
		{"ManaBox", manaBoxHeader + "\n" + `Binder,binder,"Lightning Bolt",CLU,` + set + `,<number>,foil,uncommon,2,1,<id>,` +
			"0.12,false,false,false,near_mint,zh_CN,false,EUR,2025-12-27T23:37:19.215Z", "2 clu foil zhs near_mint"},
		{"Moxfield", `"Count","Tradelist Count","Name","Edition","Condition","Language","Foil","Tags","Last Modified",` +
			`"Collector Number","Alter","Proxy","Purchase Price"` + "\n" +
			`"2","0","Lightning Bolt","clu","Good (Lightly Played)","German","foil","","2024-01-01","<number>","False",` +
			`"False",""`,
			"2 clu foil de light_played"},
		{"Archidekt", "Quantity,Name,Finish,Condition,Date Added,Language,Purchase Price,Tags,Edition Name,Edition Code," +
			"Multiverse Id,Scryfall ID,Collector Number\n" +
			"2,Lightning Bolt,Foil,MP,2024-01-01,JP,,," + set + ",clu,1,<id>,<number>", "2 clu foil ja played"},
		{"Deckbox", "Count,Tradelist Count,Name,Edition,Edition Code,Card Number,Condition,Language,Foil,Signed," +
			"Artist Proof,Printing Id,Printing Note\n" +
			"2,0,Lightning Bolt," + set + ",XYZ,<number>,Near Mint,English,foil,,,1,", "2 clu foil en near_mint"},
		{"Dragon Shield", "\"sep=,\"\nFolder Name,Quantity,Trade Quantity,Card Name,Set Code,Set Name,Card Number," +
			"Condition,Printing,Language,Price Bought,Date Bought,LOW,MID,MARKET\n" +
			"Binder,2,0,Lightning Bolt,CLU," + set + ",<number>,LightPlayed,Surge Foil,German,0,2024-01-01,1,1,1",
			"2 clu foil de light_played"},
		{"Sorted", "sep=,\nList Type,List Name,Collection,Format,Board,Quantity,Card Name,Set Code,Set Name,Card Number," +
			"Condition,Printing,Rarity,Language\n" +
			"Folder,Binder,,,,2,Lightning Bolt,clu," + set + ",<number>,NearMint,Foil,uncommon,tw", "2 clu foil zht near_mint"},
		{"Helvault", "collector_number,extras,language,name,oracle_id,quantity,scryfall_id,set_code,set_name\n" +
			"<number>,foil,de,Lightning Bolt,x,2,<id>,clu," + set, "2 clu foil de near_mint"},
		{"Deckstats", "amount,card_name,is_foil,is_pinned,set_id,set_code\n2,\"Lightning Bolt\",1,0,4711,CLU",
			"2 clu foil en near_mint"},
		{"MTGGoldfish", "Card,Set ID,Set Name,Quantity,Foil,Variation,Collector Number,Scryfall ID\n" +
			"Lightning Bolt,CLU," + set + ",2,foil,,<number>,<id>", "2 clu foil en near_mint"},
		{"TCGplayer", "Quantity,Name,Simple Name,Set,Card Number,Set Code,Printing,Condition,Language,Rarity," +
			"Product ID,SKU\n2,Lightning Bolt,Lightning Bolt," + set + ",<number>,CLU,Foil,Lightly Played,English,U,1,1",
			"2 clu foil en light_played"},
		{"TopDecked", "QUANTITY,NAME,SETCODE,SETNAME,COLLECTOR NUMBER,FINISH,LANG,CONDITION\n" +
			"2,Lightning Bolt,clu," + set + ",<number>,FOIL,de,NM", "2 clu foil de near_mint"},
	} {
		t.Run(test.app, func(t *testing.T) {
			b := newBox(t)
			number := b.texts("SELECT collector_number FROM cards WHERE id = $1", b.bolt)[0]
			text := strings.NewReplacer("<number>", number, "<id>", b.bolt).Replace(test.file)
			preview := b.preview(onlyMissing(text))
			equal(t, *preview.Source, test.app)
			equal(t, []int{preview.Cards, preview.Present, len(preview.Problems)}, []int{2, 0, 0})
			b.importList(onlyMissing(text))
			equal(t, b.texts(`
				SELECT concat_ws(' ', quantity, set_code, finish, language, condition)
				FROM entries JOIN cards ON cards.id = card_id`), []string{test.want})
		})
	}
}

func TestImportOtherLists(t *testing.T) {
	for _, test := range []struct{ name, text, want string }{
		{"only names", "Name\nDelver of Secrets", "1 isd nonfoil en near_mint"},
		{"names of sets", "Count,Name,Edition\n1,Lim-Dul the Necromancer,Time Spiral", "1 tsp foil en near_mint"},
		{"one card per line", "3x Sol Ring *F*", "3 blc foil en near_mint"},
		{
			"semicolons, as Excel writes them in Germany", "Anzahl;Karte;Sprache\n2;Sol Ring;German",
			"2 blc nonfoil de near_mint",
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			b := newBox(t)
			b.exec("UPDATE cards SET finishes = '{foil}' WHERE id = $1", b.limDul)
			preview := b.preview(onlyMissing(test.text))
			equal(t, preview.Source, nil)
			equal(t, preview.Folders, []collections.ListFolder{})
			equal(t, preview.Problems, []collections.ListProblem{})
			b.importList(onlyMissing(test.text))
			equal(t, b.inventory(unsorted), []string{test.want})
		})
	}
}

func TestImportByScryfallID(t *testing.T) {
	b := newBox(t)
	b.importList(onlyMissing("Name,Scryfall ID\nBlitzschlag," + strings.ToUpper(b.alphaBolt)))
	equal(t, b.inventory(unsorted), []string{"1 lea nonfoil en near_mint"})
}

func TestImportOwnExport(t *testing.T) {
	b := newBox(t)
	first, second := b.create("Box"), b.create("Copy")
	list := "Quantity,Name,Set,Foil,Language,Condition\n2,Lightning Bolt,CLU,foil,de,played\n1,Delver of Secrets,,,ja,mint"
	b.importList(into("Box", list))
	file := must(collections.ExportCSV(t.Context(), b.db, &first))
	number := func(id string) string { return b.texts("SELECT collector_number FROM cards WHERE id = $1", id)[0] }
	equal(t, file, "Quantity,Name,Set code,Collector number,Foil,Language,Condition,Scryfall ID\r\n"+
		"1,Delver of Secrets // Insectile Aberration,ISD,"+number(b.delver)+",,ja,mint,"+b.delver+"\r\n"+
		"2,Lightning Bolt,CLU,"+number(b.bolt)+",foil,de,played,"+b.bolt+"\r\n")
	b.importList(into("Copy", file))
	equal(t, b.inventory(second), b.inventory(first))
	equal(t, len(b.inventory(second)), 2)
	equal(t, strings.Count(must(collections.ExportCSV(t.Context(), b.db, nil)), "\r\n"), 5)
}

func TestImportProblems(t *testing.T) {
	b := newBox(t)
	text := "Quantity,Name,Set,Number\n1,Lightnin Bolt,,\nviele,Sol Ring,,\n2,Sol Ring,LEA,7\n4,Sol Ring,,\n" +
		"0,Sol Ring,,\n1.5,Sol Ring,,\n10000,Sol Ring,,\n-1,Sol Ring,,"
	preview := b.preview(onlyMissing(text))
	equal(t, preview.Cards, 6)
	invalid := apperr.NewMessage("invalidQuantity", nil)
	otherPrinting := apperr.NewMessage("otherPrinting", apperr.Params{"printing": "LEA 7"})
	equal(t, preview.Problems, []collections.ListProblem{
		{Line: 2, Text: "Lightnin Bolt", Message: apperr.NewMessage("unknownCard", nil)},
		{Line: 3, Text: "Sol Ring", Message: invalid},
		{Line: 4, Text: "Sol Ring", Message: otherPrinting, Added: true},
		{Line: 7, Text: "Sol Ring", Message: invalid}, {Line: 8, Text: "Sol Ring", Message: invalid},
		{Line: 9, Text: "Sol Ring", Message: invalid},
	})
	b.importList(onlyMissing(text))
	equal(t, b.inventory(unsorted), []string{"6 blc nonfoil en near_mint"})
}

func TestImportLeavesOutProxies(t *testing.T) {
	b := newBox(t)
	preview := b.preview(onlyMissing(manaBox(
		manaBoxRow{"Binder", "binder", b.ring, 1, false}, manaBoxRow{"Binder", "binder", b.alphaBolt, 1, true},
	)))
	equal(t, preview.Cards, 1)
	equal(t, preview.Problems, []collections.ListProblem{{Line: 3, Text: "x", Message: apperr.NewMessage("isProxy", nil)}})
}

func TestImportWithoutCards(t *testing.T) {
	b := newBox(t)
	for _, text := range []string{"a,b\n1,2", "Hallo", "", "Name"} {
		_, err := collections.PreviewList(t.Context(), b.db, onlyMissing(text))
		fails(t, err, "noKnownCardInFile")
	}
}

func (b *box) folders() string {
	return manaBox(
		manaBoxRow{"Hobbit", "binder", b.ring, 3, false}, manaBoxRow{"Rares", "binder", b.alphaBolt, 1, false},
		manaBoxRow{"Rares", "binder", b.alphaBolt, 1, false}, manaBoxRow{"Wishlist", "list", b.elf, 4, false},
	)
}

func TestImportBindersAsCollections(t *testing.T) {
	b := newBox(t)
	hobbit := b.create("hobbit")
	equal(t, len(b.importList(onlyMissing(b.folders())).Created), 1)
	equal(t, b.sizes(), map[string]int{"hobbit": 3, "Rares": 2, "Unsorted": 0})
	equal(t, b.inventory(hobbit), []string{"3 blc nonfoil de near_mint"})
}

func TestImportChosenFolders(t *testing.T) {
	b := newBox(t)
	preview := b.preview(onlyMissing(b.folders()))
	equal(t, preview.Cards, 5)
	equal(t, preview.Folders, []collections.ListFolder{
		{ID: "binder/Hobbit", Name: "Hobbit", Kind: "binder", Cards: 3, IsChosen: true},
		{ID: "binder/Rares", Name: "Rares", Kind: "binder", Cards: 2, IsChosen: true},
		{ID: "list/Wishlist", Name: "Wishlist", Kind: "list", Cards: 4, IsChosen: false},
	})
	wishes := onlyMissing(b.folders())
	wishes.Folders = []string{"list/Wishlist"}
	b.importList(wishes)
	equal(t, b.sizes(), map[string]int{"Wishlist": 4, "Unsorted": 0})
	wishes.Folders = []string{}
	equal(t, b.preview(wishes).Cards, 0)
}

func TestImportFileWithOnlyAList(t *testing.T) {
	b := newBox(t)
	equal(t, b.preview(onlyMissing(manaBox(manaBoxRow{"Binder", "list", b.elf, 4, false}))).Cards, 4)
}

func TestImportReportsProblemsOfChosenFolders(t *testing.T) {
	b := newBox(t)
	input := onlyMissing(b.folders() + "\nWishlist,list,Unbekannt,XXX,X,1,normal,rare,1")
	equal(t, len(b.preview(input).Problems), 0)
	input.Folders = []string{"list/Wishlist"}
	equal(t, len(b.preview(input).Problems), 1)
}

func TestImportIntoOneCollection(t *testing.T) {
	b := newBox(t)
	b.importList(into("All of ManaBox", b.folders()))
	equal(t, b.sizes(), map[string]int{"All of ManaBox": 5, "Unsorted": 0})
	b.importList(into("all of manabox", "1 Sol Ring"))
	equal(t, b.sizes(), map[string]int{"All of ManaBox": 6, "Unsorted": 0})

	for _, id := range []int{99, -1} {
		gone := onlyMissing("1 Sol Ring")
		gone.To = &collections.Target{ID: id}
		_, err := collections.ImportList(t.Context(), b.db, gone)
		fails(t, err, "collectionGone")
	}
}

func TestImportWithoutFolder(t *testing.T) {
	b := newBox(t)
	text := manaBox(manaBoxRow{"", "", b.ring, 1, false}, manaBoxRow{"Rares", "binder", b.alphaBolt, 1, false})
	b.importList(onlyMissing(text))
	equal(t, b.sizes(), map[string]int{"Rares": 1, "Unsorted": 1})
}

func TestImportFolderWithALongName(t *testing.T) {
	b := newBox(t)
	b.importList(onlyMissing(manaBox(manaBoxRow{strings.Repeat("ä", 100), "binder", b.ring, 1, false})))
	equal(t, b.sizes(), map[string]int{strings.Repeat("ä", 80): 1, "Unsorted": 0})
}

func TestImportAgain(t *testing.T) {
	b := newBox(t)
	b.importList(onlyMissing(manaBox(manaBoxRow{"Binder", "binder", b.ring, 2, false})))
	text := manaBox(
		manaBoxRow{"Binder", "binder", b.ring, 3, false}, manaBoxRow{"Binder", "binder", b.alphaBolt, 1, false},
	)
	preview := b.preview(onlyMissing(text))
	equal(t, []int{preview.Cards, preview.Present}, []int{4, 2})
	added := b.importList(onlyMissing(text)).Copies
	equal(t, []int{len(added), added[0].Quantity, added[1].Quantity}, []int{2, 1, 1})
	equal(t, b.sizes(), map[string]int{"Binder": 4, "Unsorted": 0})
	equal(t, *b.importList(onlyMissing(text)), collections.ListResult{
		Copies: []collections.DatedCopy{}, Redated: []collections.Redated{}, Created: []int{},
	})
	b.importList(collections.ListInput{Text: text})
	equal(t, b.sizes(), map[string]int{"Binder": 8, "Unsorted": 0})
}

func TestImportCreatesNoEmptyCollection(t *testing.T) {
	b := newBox(t)
	input := onlyMissing(manaBox(manaBoxRow{"Binder", "binder", b.ring, 1, false}))
	input.To = &collections.Target{ID: unsorted}
	b.importList(input)
	b.importList(input)
	equal(t, b.sizes(), map[string]int{"Unsorted": 1})
}

func TestUndoImport(t *testing.T) {
	b := newBox(t)
	box := b.create("Box")
	b.add(box, b.ring, 1, func(copy *collections.Copy) { copy.Language = "de" })
	result := b.importList(onlyMissing(manaBox(
		manaBoxRow{"Box", "binder", b.ring, 3, false}, manaBoxRow{"New", "binder", b.alphaBolt, 1, false},
	)))
	equal(t, b.sizes(), map[string]int{"Box": 3, "New": 1, "Unsorted": 0})
	equal(t, collections.UndoImport(t.Context(), b.db, *result), nil)
	equal(t, b.sizes(), map[string]int{"Box": 1, "Unsorted": 0})
}

func TestUndoImportKeepsCollectionsInUse(t *testing.T) {
	b := newBox(t)
	result := b.importList(into("New", "1 Sol Ring"))
	b.add(result.Created[0], b.alphaBolt, 1)
	equal(t, collections.UndoImport(t.Context(), b.db, *result), nil)
	equal(t, b.sizes(), map[string]int{"New": 1, "Unsorted": 0})
}
