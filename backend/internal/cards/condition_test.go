package cards_test

import (
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5"
)

const (
	bolt   = "Lightning Bolt"
	limDul = "Lim-Dûl the Necromancer"
	elf    = "Bloodbraid Elf"
	ring   = "Sol Ring"
	delver = "Delver of Secrets // Insectile Aberration"
	goblin = "Goblin"
)

// find answers the values of a column for the printings that match.
func find(t *testing.T, db store.DB, column, search string, isForPrints bool) []string {
	t.Helper()
	condition, args := cards.Condition(search, cards.Scope{IsForPrints: isForPrints})
	rows, err := db.Query(t.Context(), "SELECT DISTINCT "+column+" FROM cards WHERE "+condition+" ORDER BY "+column, args)
	if err != nil {
		t.Fatalf("%q: %v", search, err)
	}
	values, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatalf("%q: %v", search, err)
	}
	return values
}

func TestCondition(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardtest.Sample()...)
	all := []string{elf, delver, bolt, limDul, ring}

	for search, want := range map[string][]string{
		"":                      all,
		"lim dul":               {limDul},
		"LIM-DÛL":               {limDul},
		"bolt light":            {bolt},
		`t:"wizard creature"`:   {delver, limDul},
		"t:instant,artifact":    {bolt, ring},
		"-t:creature,instant":   {ring},
		"t:,":                   all,
		`o:"any target"`:        {bolt},
		"o:HASTE":               {elf},
		"c:r":                   {elf, bolt},
		"c>r":                   {elf},
		"c=r":                   {bolt},
		"c<rg":                  {bolt, ring},
		"c<=r":                  {bolt, ring},
		"c:u":                   {delver},
		"c:c":                   {ring},
		"id:gruul":              {elf, bolt, ring},
		"mv>=4":                 {elf, limDul},
		"mv>1 mv<7":             {elf},
		"mv<1e999":              all,
		"r:mythic":              {limDul},
		"r:m,u -c:g":            {delver, bolt, limDul, ring},
		"s:isd":                 {delver},
		"s:bloomburrow":         {ring},
		"s=BLC":                 {ring},
		"s=bloomburrow":         {},
		"s:isd,blc":             {delver, ring},
		"s:ISD,bloomburrow":     {delver, ring},
		"s=isd,BLC,bloom":       {delver, ring},
		"-s:isd,blc":            {elf, bolt, limDul},
		"-s=isd -s=blc -s=lea":  {elf, bolt, limDul},
		"f:vintage":             {ring},
		"f:legacy":              {delver, bolt},
		"-t:creature":           {bolt, ring},
		"goblin":                {},
		"goblin include:extras": {goblin},
		"-include:extras c:r":   {elf, goblin, bolt},
		"bolt c:pink":           {bolt},
		"100%":                  {},
		"o:%":                   {},
		`o:\`:                   {},
		"o:\x00":                {},
		"o:\xff":                {},
		"-o:_":                  all,
		"t:artifact,creature t:\"legendary creature\"": {limDul},

		"t:instant or t:artifact":          {bolt, ring},
		"t:creature mv<2 or t:instant":     {delver, bolt},
		"t:creature (mv<2 or c:b)":         {delver, limDul},
		"t:creature -(mv<2 or c:b)":        {elf},
		"-(t:creature c:r)":                {delver, bolt, limDul, ring},
		"-(-(t:instant))":                  {bolt},
		"t:creature (mv<2 or (c:r mv=4":    {elf, delver},
		"t:instant or":                     {bolt},
		"or t:instant or or ()":            {bolt},
		"-() -(or) (":                      all,
		"t:instant or c:pink":              {bolt},
		"t:instant or (c:pink)":            {bolt},
		"t:instant or -c:pink":             {bolt},
		"t:instant or - or -(\"\" c:pink)": {bolt},
		"-(t:creature c:pink)":             {bolt, ring},
		"t:instant or include:extras":      {bolt},
		"goblin or (bolt include:extras)":  {goblin, bolt},
		"goblin or t:instant":              {bolt},
		"t:instant)":                       {},
		"t:instant or t:artifact) c:r":     {},
		"-is:owned or t:instant":           all,
		"not:owned t:instant":              {bolt},
		"mv!=1":                            {elf, limDul},
		"-mv!=1":                           {delver, bolt, ring},
		"s!=lea t!=creature":               {bolt, ring},
		"c!=r":                             {elf, delver, limDul, ring},
		"id!=c":                            {elf, delver, bolt, limDul},
	} {
		if names := find(t, db, "name", search, false); !slices.Equal(names, want) {
			t.Errorf("%q: got %q, want %q", search, names, want)
		}
	}
}

func TestConditionForExactNames(t *testing.T) {
	db := storetest.New(t)
	kaboom := cardtest.Named("Kaboom! // Æther-Bûrst’s End")
	kaboom.FlavorName = new("Godzilla, King // “Boom”")
	cardtest.Insert(t, db, cardtest.Named("Fire // Ice"), cardtest.Named("Fire"), cardtest.Named("Fire Ice Storm"), kaboom)
	for search, want := range map[string][]string{
		"!fire":                 {"Fire", "Fire // Ice"},
		"!ICE":                  {"Fire // Ice"},
		`!"fire // ice"`:        {"Fire // Ice"},
		`!"fire ice storm"`:     {"Fire Ice Storm"},
		"!storm":                {},
		"!fi":                   {},
		"-!fire":                {"Fire Ice Storm", kaboom.Name},
		"!fire ice":             {"Fire // Ice"},
		"!kaboom":               {kaboom.Name},
		`!"aether burst's end"`: {kaboom.Name},
		`!"godzilla king"`:      {kaboom.Name},
		"!boom":                 {kaboom.Name},
		"!king":                 {},
		`!"" fire -ice`:         {"Fire"},
	} {
		expect(t, search, find(t, db, "name", search, false), want)
	}
}

func TestConditionForTheRulesText(t *testing.T) {
	db := storetest.New(t)
	card := func(name, typeLine, text string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.TypeLine, card.OracleText = name, typeLine, text
		})
	}
	const garden, tower, krenko, archlich, siren, shock = "Garden", "Tower", "Krenko, Boss", "Acererak the Archlich",
		"Siren // Lullaby", "Shock"
	cardtest.Insert(t, db,
		card(garden, "Land", "({T}: Add {G}.)\nGarden enters tapped."),
		card(tower, "Land", "This land enters tapped.\n{T}: Add {C}."),
		card(krenko, "Legendary Creature — Goblin", "Haste (This creature can attack this turn.)\nWhenever Krenko attacks, draw a card."),
		card(archlich, "Legendary Creature — Zombie", "When Acererak enters, venture."),
		card(shock, "Instant", "Shock deals 2 damage. (This spell costs {R} until end of turn.)"),
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Name = siren
			card.CardFaces = []cards.ScryfallFace{
				{Name: "Siren", OracleText: "Siren enters tapped."}, {Name: "Lullaby", OracleText: "Exile Lullaby this way."},
			}
		}),
	)
	for search, want := range map[string][]string{
		`o:"~ enters tapped"`:         {garden, siren, tower},
		`o:"this land enters tapped"`: {tower},
		`o:"garden enters"`:           {garden},
		`o:"~ enters"`:                {archlich, garden, siren, tower},
		`o:"whenever ~ attacks"`:      {krenko},
		`o:"exile ~ this way"`:        {siren},
		`o:"this turn"`:               {},
		`fo:"this turn"`:              {krenko},
		`o:"add {G}"`:                 {},
		`fo:"add {G}"`:                {garden},
		`fo:"~ deals"`:                {shock},
		`o:"until end" or o:"draw"`:   {krenko},
		`-o:~`:                        {},
		`t:land -fo:"({T}"`:           {tower},
	} {
		expect(t, search, find(t, db, "name", search, false), want)
	}
}

func TestConditionForStats(t *testing.T) {
	db := storetest.New(t)
	creature := func(power, toughness string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Power, card.Toughness, card.CMC = power+"/"+toughness, &power, &toughness, new(3.0)
		})
	}
	cardtest.Insert(t, db, creature("3", "2"), creature("*", "1+*"), creature("-1", "7-*"), creature("+2", "2"),
		creature("2.5", "3.5"), creature("?", ".5"), cardtest.Named("Rock"),
		cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.Loyalty = "Jace", new("3") }),
		cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.Loyalty = "Nissa", new("X") }))
	for search, want := range map[string][]string{
		"pow>=2.5":          {"2.5/3.5", "3/2"},
		"power:*":           {"*/1+*", "?/.5"},
		"pow=0":             {"*/1+*", "?/.5"},
		"pow<0":             {"-1/7-*"},
		"tou:1":             {"*/1+*"},
		"toughness>6":       {"-1/7-*"},
		"pow>tou":           {"3/2"},
		"pow=toughness":     {"+2/2"},
		"pt=5":              {"3/2"},
		"powtou:6 pow>1":    {"2.5/3.5"},
		"pow=mv":            {"3/2"},
		"mv<=power":         {"3/2"},
		"pow!=3 tou=2":      {"+2/2"},
		"-pow=3 -tou>0":     {"Jace", "Nissa", "Rock"},
		"-pow<9":            {"Jace", "Nissa", "Rock"},
		"loy=3":             {"Jace"},
		"loyalty<mv":        {"Nissa"},
		"-(loy=3 or pow>0)": {"*/1+*", "-1/7-*", "?/.5", "Nissa", "Rock"},
		"loy>1e99 or pow=3": {"3/2"},
	} {
		expect(t, search, find(t, db, "name", search, false), want)
	}
}

func TestConditionForEachFormat(t *testing.T) {
	db := storetest.New(t)
	for _, format := range cards.Formats {
		cardtest.Insert(t, db, cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Legalities = format, cardtest.Legal(format)
		}))
	}
	for _, format := range cards.Formats {
		expect(t, format, find(t, db, "name", "f:"+format, false), []string{format})
	}
}

func TestConditionForOwnData(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	alpha, dul := sample[cardtest.AlphaBolt], sample[cardtest.LimDul]
	change(t, db, "INSERT INTO collections (id, name) VALUES (1, 'Trade 100%')")
	change(t, db, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (1, $1, 'nonfoil', 'en', 'good', 3), (0, $2, 'foil', 'en', 'good', 1)`, alpha.ID, dul.ID)
	change(t, db, "INSERT INTO tags (id, name) VALUES (1, 'Ärger 1')")
	change(t, db, "INSERT INTO card_tags (oracle_id, tag_id) VALUES ($1, 1)", alpha.OracleID)

	for _, test := range []struct {
		search      string
		isForPrints bool
		want        []string
	}{
		{"is:owned", false, []string{"clu", "lea", "tsp"}},
		{"is:owned", true, []string{"lea", "tsp"}},
		{"-is:owned", false, []string{"arb", "blc", "isd"}},
		{"-is:owned", true, []string{"arb", "blc", "clu", "isd"}},
		{"owned:3", true, []string{"lea"}},
		{"owned>1", false, []string{"clu", "lea"}},
		{"owned=0", false, []string{"arb", "blc", "isd"}},
		{"owned<3", true, []string{"arb", "blc", "clu", "isd", "tsp"}},
		{"owned<=1 owned>=1", false, []string{"tsp"}},
		{"owned>=2.5", true, []string{"lea"}},
		{`tag:"Ärger 1"`, false, []string{"clu", "lea"}},
		{`tag:"ÄRGER 1"`, false, []string{"clu", "lea"}},
		{"tag:Ärger", false, []string{}},
		{"in:trade", false, []string{"lea"}},
		{"in:100%", false, []string{"lea"}},
		{"in=trade", false, []string{}},
		{`in="trade 100%"`, false, []string{"lea"}},
		{"in:unsorted", false, []string{"tsp"}},
		{`in:"ohne kollektion"`, false, []string{"tsp"}},
		{"-in:trade -in:unsorted", false, []string{"arb", "blc", "clu", "isd"}},
	} {
		if got := find(t, db, "set_code", test.search, test.isForPrints); !slices.Equal(got, test.want) {
			t.Errorf("%q for prints %t: got %q, want %q", test.search, test.isForPrints, got, test.want)
		}
	}
}
