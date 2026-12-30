package collections

import (
	"cmp"
	"context"
	"slices"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
)

const MaxName = 80

// ownedKinds are the folders with cards of the person. Lists and decks of other apps often hold cards that are only
// wished for, or that are in a binder as well.
var ownedKinds = []string{"", "binder", "folder"}

type ListInput struct {
	// Text is a CSV file of another app, or a list with one card per line.
	Text string
	// To is the collection for all cards. Without one every folder of the file becomes a collection of the same name.
	To *Target
	// Folders are the IDs of those to import. Nil chooses the ones that hold cards the person owns.
	Folders []string
	// OnlyMissing counts copies that are already in the collection, so that importing a file again adds nothing twice.
	OnlyMissing bool
}

// Target is a collection by its ID or, when it may be new, by its name.
type Target struct {
	ID   int
	Name string
}

type ListPreview struct {
	// Source is the app that wrote the file, if its columns show that.
	Source *string `json:"source"`
	// Folders is empty when the file does not sort its cards into folders.
	Folders []ListFolder `json:"folders"`
	// Cards are the copies in the chosen folders, and Present how many of them are already where they would go.
	Cards   int `json:"cards"`
	Present int `json:"present"`
	// Redated are those of the present copies that get an earlier date from the file.
	Redated  int           `json:"redated"`
	Problems []ListProblem `json:"problems"`
}

type ListFolder struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Cards    int    `json:"cards"`
	IsChosen bool   `json:"isChosen"`
}

type ListProblem struct {
	Line    int            `json:"line"`
	Text    string         `json:"text"`
	Message apperr.Message `json:"message"`
	Added   bool           `json:"added"`
}

// ListResult is what an import has changed, which is all it takes to undo it.
type ListResult struct {
	Copies  []DatedCopy `json:"copies"`
	Redated []Redated   `json:"redated"`
	Created []int       `json:"created"`
}

// Redated copies were already there and got the date from the file.
type Redated struct {
	DatedCopy
	Before store.Time `json:"before"`
}

func PreviewList(ctx context.Context, db store.DB, input ListInput) (*ListPreview, error) {
	plan, err := planImport(ctx, db, input)
	if err != nil {
		return nil, err
	}
	missing, redated, err := plan.compare(ctx, db)
	if err != nil {
		return nil, err
	}
	for _, copy := range plan.copies {
		plan.preview.Cards += copy.Quantity
	}
	plan.preview.Present = plan.preview.Cards
	for _, copy := range missing {
		plan.preview.Present -= copy.Quantity
	}
	for _, copy := range redated {
		plan.preview.Redated += copy.Quantity
	}
	return &plan.preview, nil
}

func ImportList(ctx context.Context, db store.DB, input ListInput) (*ListResult, error) {
	result := &ListResult{Copies: []DatedCopy{}, Redated: []Redated{}}
	err := store.Change(ctx, db, func(tx pgx.Tx) error {
		plan, err := planImport(ctx, tx, input)
		if err != nil {
			return err
		}
		if input.OnlyMissing {
			if result.Copies, result.Redated, err = plan.compare(ctx, tx); err != nil {
				return err
			}
		} else {
			result.Copies = append(result.Copies, plan.copies...)
		}
		if result.Created, err = plan.createCollections(ctx, tx, result.Copies); err != nil {
			return err
		}
		touched := result.touched()
		stock, err := readStock(ctx, tx, touched)
		if err != nil {
			return err
		}
		if err := stock.assertCollections(touched...); err != nil {
			return err
		}
		// The first one comes last, because the entry gets its date.
		for _, copy := range slices.Backward(result.Redated) {
			stock.redate(copy.Copy, copy.Before, copy.AddedAt)
		}
		for _, copy := range result.Copies {
			stock.putDated(copy)
		}
		return stock.write(ctx, tx)
	})
	return result, err
}

func (r *ListResult) touched() []Copy {
	touched := withoutDates(r.Copies)
	for _, copy := range r.Redated {
		touched = append(touched, copy.Copy)
	}
	return touched
}

// UndoImport keeps collections that the import has created when there are other cards in them by now.
func UndoImport(ctx context.Context, db store.DB, result ListResult) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		stock, err := readStock(ctx, tx, result.touched())
		if err != nil {
			return err
		}
		for _, copy := range result.Copies {
			stock.takeDated(copy)
		}
		for _, copy := range result.Redated {
			stock.redate(copy.Copy, copy.AddedAt, copy.Before)
		}
		if err := stock.write(ctx, tx); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `
			DELETE FROM collections WHERE id = ANY ($1) AND id <> $2 AND id NOT IN (SELECT collection_id FROM entries)`,
			result.Created, Unsorted)
		return err
	})
}

type importPlan struct {
	preview ListPreview
	// copies start with the ones that were added first. Those without a date count as added now.
	copies []DatedCopy
	// newNames are those of collections that do not exist yet. Until then they have negative IDs.
	newNames map[int]string
}

func planImport(ctx context.Context, db store.DB, input ListInput) (*importPlan, error) {
	source, rows := readListFile(input.Text)
	known, problems, err := findCards(ctx, db, rows)
	if err != nil {
		return nil, err
	}
	if len(known) == 0 {
		return nil, apperr.BadRequest("noKnownCardInFile", nil)
	}
	folders := listFolders(known, input.Folders)
	isLeftOut := map[string]bool{}
	for _, folder := range folders {
		isLeftOut[folder.ID] = !folder.IsChosen
	}
	plan := &importPlan{preview: ListPreview{Folders: folders, Problems: []ListProblem{}}}
	if source != "" {
		plan.preview.Source = &source
	}
	for _, problem := range problems {
		if !isLeftOut[problem.row.folderID()] {
			plan.preview.Problems = append(plan.preview.Problems, problem.ListProblem)
		}
	}
	known = slices.DeleteFunc(known, func(row listRow) bool { return isLeftOut[row.folderID()] })
	return plan, plan.place(ctx, db, known, input.To)
}

type rowProblem struct {
	ListProblem
	row listRow
}

// findCards answers the rows whose card is known, and the problems with the others.
func findCards(ctx context.Context, db store.DB, rows []listRow) ([]listRow, []rowProblem, error) {
	wanted := make([]cards.Wanted, len(rows))
	for index, row := range rows {
		wanted[index] = row.wanted
	}
	found, err := cards.NewFinder(db, nil).FindAll(ctx, wanted)
	if err != nil {
		return nil, nil, err
	}
	var known []listRow
	var problems []rowProblem
	for index, row := range rows {
		report := func(message apperr.Message, added bool) {
			problems = append(problems, rowProblem{ListProblem{row.line, row.text, message, added}, row})
		}
		card := found[index]
		switch {
		case row.copy.Quantity == 0:
			continue
		case row.isProxy:
			report(apperr.NewMessage("isProxy", nil), false)
			continue
		case row.copy.Quantity < 0:
			report(apperr.NewMessage("invalidQuantity", nil), false)
			continue
		case card == nil:
			report(apperr.NewMessage("unknownCard", nil), false)
			continue
		}
		if card.Differs != cards.SameCard {
			report(card.DescribeDifference(cmp.Or(row.wanted.Set, row.wanted.SetName), row.wanted.Number), true)
		}
		row.copy.CardID = card.ID
		if len(card.Finishes) > 0 && !slices.Contains(card.Finishes, row.copy.Finish) {
			row.copy.Finish = card.Finishes[0]
		}
		known = append(known, row)
	}
	return known, problems, nil
}

// folderID keeps a binder and a list with the same name apart.
func (r listRow) folderID() string { return r.kind + "/" + r.folder }

func (r listRow) isOwned() bool { return slices.Contains(ownedKinds, r.kind) }

func listFolders(rows []listRow, chosen []string) []ListFolder {
	hasOwned := slices.ContainsFunc(rows, listRow.isOwned)
	folders := []ListFolder{}
	places := map[string]int{}
	hasNames := false
	for _, row := range rows {
		id := row.folderID()
		place, exists := places[id]
		if !exists {
			place = len(folders)
			places[id] = place
			isChosen := row.isOwned() || !hasOwned
			if chosen != nil {
				isChosen = slices.Contains(chosen, id)
			}
			folders = append(folders, ListFolder{ID: id, Name: row.folder, Kind: row.kind, IsChosen: isChosen})
			hasNames = hasNames || row.folder != ""
		}
		folders[place].Cards += row.copy.Quantity
	}
	if !hasNames {
		return []ListFolder{}
	}
	return folders
}

// place decides which collection every copy goes to.
func (p *importPlan) place(ctx context.Context, db store.DB, rows []listRow, to *Target) error {
	existing, err := List(ctx, db)
	if err != nil {
		return err
	}
	ids := map[string]int{"": Unsorted}
	for _, collection := range existing {
		ids[strings.ToLower(collection.Name)] = collection.ID
	}
	p.newNames = map[int]string{}
	idOf := func(name string) int {
		key := strings.ToLower(name)
		if _, isKnown := ids[key]; !isKnown {
			ids[key] = -len(p.newNames) - 1
			p.newNames[ids[key]] = name
		}
		return ids[key]
	}

	now := time.Now().Truncate(time.Millisecond)
	for _, row := range rows {
		copy := row.copy
		switch {
		case to == nil:
			copy.CollectionID = idOf(shorten(row.folder, MaxName))
		case to.Name != "":
			copy.CollectionID = idOf(to.Name)
		default:
			copy.CollectionID = to.ID
		}
		if row.addedAt.IsZero() {
			row.addedAt = now
		}
		p.copies = append(p.copies, DatedCopy{Copy: copy, AddedAt: store.Time{Time: row.addedAt}})
	}
	slices.SortStableFunc(p.copies, func(a, b DatedCopy) int { return a.AddedAt.Compare(b.AddedAt.Time) })
	return nil
}

// compare answers the copies that are not where they would go yet, and those that are there with a later date. If only
// some copies of a card are there, they are the ones that were added first.
func (p *importPlan) compare(ctx context.Context, db store.DB) ([]DatedCopy, []Redated, error) {
	stock, err := readStock(ctx, db, withoutDates(p.copies))
	if err != nil {
		return nil, nil, err
	}
	missing, redated := []DatedCopy{}, []Redated{}
	for _, copy := range p.copies {
		present, _ := stock.take(copy.Copy)
		if present.Quantity > 0 && copy.AddedAt.Before(present.AddedAt.Time) {
			earlier := copy
			earlier.Quantity = present.Quantity
			redated = append(redated, Redated{earlier, present.AddedAt})
		}
		if copy.Quantity -= present.Quantity; copy.Quantity > 0 {
			missing = append(missing, copy)
		}
	}
	return missing, redated, nil
}

// createCollections creates the ones that do not exist yet and gives their IDs to the copies.
func (p *importPlan) createCollections(ctx context.Context, tx pgx.Tx, copies []DatedCopy) ([]int, error) {
	created := []int{}
	newIDs := map[int]int{}
	for index, copy := range copies {
		name, isNew := p.newNames[copy.CollectionID]
		if !isNew {
			continue
		}
		id, exists := newIDs[copy.CollectionID]
		if !exists {
			var err error
			if id, err = create(ctx, tx, name, ""); err != nil {
				return nil, err
			}
			newIDs[copy.CollectionID] = id
			created = append(created, id)
		}
		copies[index].CollectionID = id
	}
	return created, nil
}

// shorten counts like JavaScript does.
func shorten(text string, limit int) string {
	units := utf16.Encode([]rune(text))
	return string(utf16.Decode(units[:min(len(units), limit)]))
}
