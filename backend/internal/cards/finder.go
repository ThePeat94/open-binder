package cards

import (
	"cmp"
	"context"
	"maps"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
)

type Wanted struct {
	Name string
	// FullName is the name with everything behind it, because some names end in brackets themselves.
	FullName string
	// Set is the code or the name of the set.
	Set string
	// SetName helps when the app where the list comes from has its own codes.
	SetName    string
	Number     string
	ScryfallID string
}

type Found struct {
	ID       string   `db:"id"`
	Name     string   `db:"name"`
	Finishes []string `db:"finishes"`
	Flavor   *string  `db:"flavor_name"`
	// Differs says how the found card differs from the wanted one.
	Differs Difference `db:"-"`
}

type Difference string

const (
	SameCard     Difference = ""
	OtherNumber  Difference = "number"
	OtherSet     Difference = "set"
	OtherName    Difference = "name"
	foundColumns            = "cards.id, cards.name, cards.finishes, cards.flavor_name"
)

// ForDeck is the deck that needs the cards.
type ForDeck struct {
	ID     int
	Format string
}

// Finder looks up cards by what a list says about them. It reads the names of all cards only once, so make a new one
// for every list. Without a printing it takes the one with the most copies in the deck, or in the collections when the
// cards are not for a deck. Otherwise it takes a regular cheap one.
type Finder struct {
	db    store.DB
	deck  *ForDeck
	names *nameIndex
	sets  map[string]string
}

func NewFinder(db store.DB, deck *ForDeck) *Finder { return &Finder{db: db, deck: deck} }

// Find answers nil for an unknown card.
func (f *Finder) Find(ctx context.Context, wanted Wanted) (*Found, error) {
	found, err := f.FindAll(ctx, []Wanted{wanted})
	if err != nil {
		return nil, err
	}
	return found[0], nil
}

// FindAll answers the card for every line of a list, or nil for an unknown one. The number of queries does not depend
// on the length of the list.
func (f *Finder) FindAll(ctx context.Context, list []Wanted) ([]*Found, error) {
	lines := make([]*line, len(list))
	for index, wanted := range list {
		lines[index] = &line{Wanted: wanted}
	}
	open := lines
	for _, find := range []func(context.Context, []*line) error{f.findByID, f.findByNumber, f.findByName} {
		if err := find(ctx, open); err != nil {
			return nil, err
		}
		open = slices.DeleteFunc(slices.Clone(open), func(l *line) bool { return l.found != nil })
	}
	found := make([]*Found, len(lines))
	for index, line := range lines {
		found[index] = line.found
	}
	return found, nil
}

type line struct {
	Wanted
	found *Found
	// set is the code of the wanted set, empty for an unknown one.
	set string
	// numbered is the card with the wanted number when it has another name.
	numbered *Found
}

type printing struct {
	Found
	Place   int    `db:"place"`
	SetCode string `db:"set_code"`
}

func (f *Finder) findByID(ctx context.Context, lines []*line) error {
	var ids []string
	for _, line := range lines {
		if line.ScryfallID != "" {
			ids = append(ids, strings.ToLower(line.ScryfallID))
		}
	}
	if len(ids) == 0 {
		return nil
	}
	rows, err := f.db.Query(ctx, "SELECT "+foundColumns+" FROM cards WHERE id = ANY ($1)", ids)
	if err != nil {
		return err
	}
	cards, err := pgx.CollectRows(rows, pgx.RowToStructByName[Found])
	byID := make(map[string]Found, len(cards))
	for _, card := range cards {
		byID[card.ID] = card
	}
	for _, line := range lines {
		if card, ok := byID[strings.ToLower(line.ScryfallID)]; ok {
			line.found = &card
		}
	}
	return err
}

func (f *Finder) findByNumber(ctx context.Context, lines []*line) error {
	var places []int
	var sets, numbers []string
	for place, line := range lines {
		if line.Set == "" && line.SetName == "" {
			continue
		}
		var err error
		if line.set, err = f.findSet(ctx, line.Set, line.SetName); err != nil {
			return err
		}
		if line.set != "" && line.Number != "" {
			places, sets, numbers = append(places, place), append(sets, line.set), append(numbers, line.Number)
		}
	}
	if len(places) == 0 {
		return nil
	}
	rows, err := f.db.Query(ctx, `
		SELECT DISTINCT ON (place) place, `+foundColumns+`, cards.set_code
		FROM unnest($1::integer[], $2::text[], $3::text[]) AS wanted (place, set_code, number)
		JOIN cards ON cards.set_code = wanted.set_code
		  AND lower(cards.collector_number) = lower(wanted.number COLLATE "C")
		ORDER BY place, cards.id`, places, sets, numbers)
	if err != nil {
		return err
	}
	printings, err := pgx.CollectRows(rows, pgx.RowToStructByName[printing])
	for _, printing := range printings {
		line := lines[printing.Place]
		if line.Name == "" || printing.isCalled(line.Name) {
			line.found = &printing.Found
		} else {
			line.numbered = &printing.Found
		}
	}
	return err
}

func (f *Finder) findByName(ctx context.Context, lines []*line) error {
	if len(lines) == 0 {
		return nil
	}
	names, err := f.allNames(ctx)
	if err != nil {
		return err
	}
	printings := map[string][]printing{}
	for _, line := range lines {
		for _, name := range []string{NormalizeName(line.FullName), NormalizeName(line.Name)} {
			if names.cards[name] != nil {
				printings[name] = nil
			}
		}
	}
	if err := f.readPrintings(ctx, printings); err != nil {
		return err
	}
	for _, line := range lines {
		if known := printings[NormalizeName(line.FullName)]; known != nil {
			line.found = new(known[0].Found)
		} else if known := printings[NormalizeName(line.Name)]; known != nil {
			line.choose(known)
		} else if line.numbered != nil {
			line.found = line.numbered
			line.found.Differs = OtherName
		}
	}
	return nil
}

// choose takes the best printing from the wanted set, or from any other.
func (l *line) choose(printings []printing) {
	index := slices.IndexFunc(printings, func(p printing) bool { return p.SetCode == l.set })
	l.found = new(printings[max(index, 0)].Found)
	if index < 0 && (l.Set != "" || l.SetName != "") {
		l.found.Differs = OtherSet
	} else if l.Number != "" {
		l.found.Differs = OtherNumber
	}
}

// Suggest answers the card with the most similar name, for typing mistakes.
func (f *Finder) Suggest(ctx context.Context, name string) (*Found, error) {
	names, err := f.allNames(ctx)
	if err != nil {
		return nil, err
	}
	closest := findClosest(NormalizeName(name), names.inOrder)
	if closest == "" {
		return nil, nil
	}
	return f.Find(ctx, Wanted{Name: closest})
}

// DescribeDifference tells the person what is not as it was wanted.
func (f Found) DescribeDifference(set, number string) apperr.Message {
	if f.Differs == OtherName {
		return apperr.NewMessage("otherName", apperr.Params{"card": f.Name})
	}
	return apperr.NewMessage("otherPrinting", apperr.Params{"printing": strings.TrimSpace(set + " " + number)})
}

func (f Found) isCalled(wanted string) bool {
	names := namesOf(f.Name)
	if f.Flavor != nil {
		names = append(names, namesOf(*f.Flavor)...)
	}
	return slices.Contains(names, NormalizeName(wanted))
}

// readPrintings fills in the printings of the cards with these names, the best ones first.
func (f *Finder) readPrintings(ctx context.Context, printings map[string][]printing) error {
	names := slices.Collect(maps.Keys(printings))
	var places []int
	var oracleIDs []string
	for place, name := range names {
		for _, oracleID := range f.names.cards[name] {
			places, oracleIDs = append(places, place), append(oracleIDs, oracleID)
		}
	}
	args := pgx.NamedArgs{"places": places, "oracle_ids": oracleIDs, "format": "vintage"}
	copies := "owned_prints"
	if f.deck != nil {
		copies = "(SELECT card_id, sum(quantity) AS quantity FROM deck_cards WHERE deck_id = @deck GROUP BY card_id)"
		args["deck"], args["format"] = f.deck.ID, cmp.Or(f.deck.Format, "vintage")
	}
	rows, err := f.db.Query(ctx, `
		SELECT place, `+foundColumns+`, cards.set_code
		FROM unnest(@places::integer[], @oracle_ids::text[]) AS wanted (place, oracle_id)
		JOIN cards ON cards.oracle_id = wanted.oracle_id
		LEFT JOIN `+copies+` AS copies ON copies.card_id = cards.id
		ORDER BY cards.is_extra, (cards.legalities ->> @format::text IN ('legal', 'restricted')) DESC NULLS LAST,
		  copies.quantity DESC NULLS LAST, cards.deck_first DESC`, args)
	if err != nil {
		return err
	}
	found, err := pgx.CollectRows(rows, pgx.RowToStructByName[printing])
	for _, printing := range found {
		name := names[printing.Place]
		printings[name] = append(printings[name], printing)
	}
	return err
}

// findSet knows sets by their code and by their name.
func (f *Finder) findSet(ctx context.Context, names ...string) (string, error) {
	if f.sets == nil {
		rows, err := f.db.Query(ctx, "SELECT DISTINCT set_code, set_name FROM cards ORDER BY set_code")
		if err != nil {
			return "", err
		}
		var code, name string
		codes, byName := map[string]string{}, map[string]string{}
		if _, err := pgx.ForEachRow(rows, []any{&code, &name}, func() error {
			codes[code] = code
			byName[strings.ToLower(name)] = code
			return nil
		}); err != nil {
			return "", err
		}
		for name, code := range byName {
			if _, isCode := codes[name]; !isCode {
				codes[name] = code
			}
		}
		f.sets = codes
	}
	for _, name := range names {
		if code := f.sets[strings.ToLower(name)]; code != "" {
			return code, nil
		}
	}
	return "", nil
}

type nameIndex struct {
	inOrder []string
	cards   map[string][]string
}

func (f *Finder) allNames(ctx context.Context) (*nameIndex, error) {
	if f.names != nil {
		return f.names, nil
	}
	rows, err := f.db.Query(ctx, `
		SELECT DISTINCT name, search_name, coalesce(flavor_name, ''), search_flavor, oracle_id FROM cards
		ORDER BY name, oracle_id`)
	if err != nil {
		return nil, err
	}
	names, flavors := newNameIndex(), newNameIndex()
	var name, searchName, flavor, searchFlavor, oracleID string
	if _, err := pgx.ForEachRow(rows, []any{&name, &searchName, &flavor, &searchFlavor, &oracleID}, func() error {
		names.add(name, searchName, oracleID)
		flavors.add(flavor, searchFlavor, oracleID)
		return nil
	}); err != nil {
		return nil, err
	}
	// A name that is only printed on some copies of a card counts when no other card is really called like that.
	for _, name := range names.inOrder {
		if flavors.cards[name] == nil {
			flavors.inOrder = append(flavors.inOrder, name)
		}
		flavors.cards[name] = names.cards[name]
	}
	f.names = flavors
	return f.names, nil
}

func newNameIndex() *nameIndex { return &nameIndex{cards: map[string][]string{}} }

func (n *nameIndex) add(name, normalized, oracleID string) {
	keys := []string{normalized}
	if front, _, isDouble := strings.Cut(name, " // "); isDouble {
		keys = append(keys, NormalizeName(front))
	}
	for _, key := range keys {
		known := n.cards[key]
		if key == "" || slices.Contains(known, oracleID) {
			continue
		}
		if known == nil {
			n.inOrder = append(n.inOrder, key)
		}
		n.cards[key] = append(known, oracleID)
	}
}

// namesOf knows double-faced and split cards by both names together and by the front name.
func namesOf(name string) []string {
	front, _, _ := strings.Cut(name, " // ")
	return []string{NormalizeName(name), NormalizeName(front)}
}

func findClosest(wanted string, names []string) string {
	if wanted == "" {
		return ""
	}
	closest, longer := "", ""
	limit := (len(wanted)+2)/3 + 1
	for _, name := range names {
		if strings.HasPrefix(name, wanted+" ") && (longer == "" || len(name) < len(longer)) {
			longer = name
		}
		if difference := len(name) - len(wanted); max(difference, -difference) >= limit {
			continue
		}
		if distance := editDistance(wanted, name, limit); distance < limit {
			limit, closest = distance, name
		}
	}
	if limit <= 2 {
		return cmp.Or(closest, longer)
	}
	return cmp.Or(longer, closest)
}

// editDistance stops at limit, since only the closest name matters.
func editDistance(a, b string, limit int) int {
	row := make([]int, len(b)+1)
	for index := range row {
		row[index] = index
	}
	for i := 1; i <= len(a); i++ {
		diagonal, smallest := i-1, i
		row[0] = i
		for j := 1; j <= len(b); j++ {
			above := row[j]
			changed := diagonal
			if a[i-1] != b[j-1] {
				changed++
			}
			row[j] = min(changed, above+1, row[j-1]+1)
			diagonal = above
			smallest = min(smallest, row[j])
		}
		if smallest >= limit {
			return limit
		}
	}
	return row[len(b)]
}
