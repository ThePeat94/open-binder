package cards_test

import (
	"maps"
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
		"c:m":                              {elf},
		"c!=multicolor":                    {delver, bolt, limDul, ring},
		"id<m":                             {delver, bolt, limDul, ring},
		"c=2":                              {elf},
		"c:1":                              {delver, bolt, limDul},
		"id>=1 id<2":                       {delver, bolt, limDul},
		"c!=0":                             {elf, delver, bolt, limDul},
		"c:7":                              {},
		"id<=prismari id>c":                {delver, bolt},
		"id<=chaos -id:c":                  {elf, delver, bolt, limDul},
		"r>=r":                             {limDul},
		"r<u":                              {bolt},
		"r>c r<=uncommon":                  {elf, delver, bolt, ring},
		"r!=c,u":                           {limDul},
		"-r!=mythic":                       {limDul},
		"edition:lea":                      {bolt},
		"banned:legacy":                    {ring},
		"restricted=Vintage":               {ring},
		"-banned:legacy r:u":               {elf, delver, bolt},
		"eur>1 eur<2":                      {ring},
		"eur=0.89 or eur:6.2":              {bolt, limDul},
		"-eur<100":                         {bolt},
		"a:moeller":                        {bolt},
		"-a:moeller":                       {elf, delver, limDul, ring},
		"prints=2":                         {bolt},
		"prints<2 sets:1 -paperprints:2":   {elf, delver, limDul, ring},
		"papersets>1":                      {bolt},
		"is:spell -is:permanent":           {bolt},
		"is:historic":                      {limDul, ring},
		"is:Foil not:nonfoil":              {},
		"t>creature c:r":                   {elf, bolt},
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

func TestConditionForManaCosts(t *testing.T) {
	db := storetest.New(t)
	card := func(cost, typeLine string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.ManaCost, card.TypeLine = cost, cost, typeLine })
	}
	const none = "no cost"
	land := card("", "Land")
	land.Name = none
	cardtest.Insert(t, db, card("{0}", "Artifact"), card("{2}{W}{W}", "Creature"), card("{12}", "Artifact"),
		card("{X}{R}", "Instant"), card("{W/U}{W/U}", "Enchantment"), card("{2/R}{R/P}", "Creature"),
		card("{G/U/P}{G}", "Planeswalker"), card("{1}{B} // {3}{B}{B}", "Creature // Sorcery"), land)
	for search, want := range map[string][]string{
		"m:ww":                 {"{2}{W}{W}"},
		"m:2":                  {"{12}", "{1}{B} // {3}{B}{B}", "{2}{W}{W}"},
		"mana:12":              {"{12}"},
		"m:{1}{2}{W}":          {},
		"m=W2w":                {"{2}{W}{W}"},
		"m=ww":                 {},
		"m>ww":                 {"{2}{W}{W}"},
		"m>2ww":                {},
		"m<3WW":                {"{0}", "{2}{W}{W}"},
		"m<=2ww m!=0":          {"{2}{W}{W}"},
		"m<2ww":                {"{0}"},
		"m=0":                  {"{0}"},
		"m:{u/w}":              {"{W/U}{W/U}"},
		"m={U/W}{w/u}":         {"{W/U}{W/U}"},
		"m:w":                  {"{2}{W}{W}"},
		"m:{r/p}":              {"{2/R}{R/P}"},
		"m:{2/r} -m:r":         {"{2/R}{R/P}"},
		"m:{u/g/p}":            {"{G/U/P}{G}"},
		"m:xr":                 {"{X}{R}"},
		"m:1b or m=3bb":        {"{1}{B} // {3}{B}{B}"},
		"m:4b":                 {},
		"-m>=0":                {none},
		"m:999999999999":       {},
		"devotion:ww":          {"{2}{W}{W}", "{W/U}{W/U}"},
		"devotion:{u/w}":       {"{2}{W}{W}", "{G/U/P}{G}", "{W/U}{W/U}"},
		"devotion=r":           {},
		"devotion=rr":          {"{2/R}{R/P}"},
		"devotion>b":           {},
		"devotion:{g/u}{g/u}":  {"{G/U/P}{G}", "{W/U}{W/U}"},
		"devotion<g t:land":    {none},
		"devotion!=g mv=1 m:x": {},
	} {
		expect(t, search, find(t, db, "name", search, false), want)
	}
}

func TestConditionForPrintings(t *testing.T) {
	db := storetest.New(t)
	card := func(set, number, day, artist string, finishes ...string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Set, card.CollectorNumber, card.ReleasedAt, card.Artist = "Wall", set, number, day, &artist
			card.Finishes = finishes
			if set == "new" {
				card.Rarity = "mythic"
			}
		})
	}
	cardtest.Insert(t, db, card("old", "5", "1994-06-01", "Véronique Meignaud", "nonfoil"),
		card("mid", "12a", "2015-07-17", "Jason A. Engle", "nonfoil", "foil"),
		card("new", "GR8", "2015-11-13", "田中", "foil"), card("fut", "100", "9000-01-02", "Phil & Kaja Foglio", "etched"),
		cardtest.New(func(card *cards.ScryfallCard) {
			card.Set, card.ReleasedAt, card.Rarity = "one", "2020-02-02", "rare"
		}))
	for search, want := range map[string][]string{
		"wall cn:5":                     {"old"},
		"wall cn:12A":                   {"mid"},
		"wall cn:12":                    {},
		"wall cn!=gr8 number!=5":        {"fut", "mid"},
		"wall cn>5":                     {"fut", "mid", "new"},
		"wall cn>=12 cn<100":            {"mid"},
		"date:2015":                     {"mid", "new"},
		"year:2015 date!=2015-07":       {"new"},
		"date:2015-07-17":               {"mid"},
		"year<=1994":                    {"old"},
		"year<2015":                     {"old"},
		"date>=2015-08 year<2020":       {"new"},
		"date>2015-07-17 date<one":      {"new"},
		"date>2015 date<=ONE":           {"one"},
		"year>2015 date<now":            {"one"},
		"date>today":                    {"fut"},
		"date>none or date!=none":       {},
		`a:"veronique"`:                 {"old"},
		`artist:"jason a engle"`:        {"mid"},
		"a:中":                           {"new"},
		"a:foglio a:phil":               {"fut"},
		"in:mid":                        {"fut", "mid", "new", "old"},
		"in:ONE":                        {"one"},
		"in:one,old":                    {"fut", "mid", "new", "old", "one"},
		"in=mid -s:mid":                 {"fut", "new", "old"},
		"-in:mid":                       {"one"},
		"in:mythic":                     {"fut", "mid", "new", "old"},
		"in:r":                          {"one"},
		"in:c,m":                        {"fut", "mid", "new", "old"},
		"in:nowhere":                    {},
		"is:foil":                       {"mid", "new", "one"},
		"is:foil is:nonfoil":            {"mid", "one"},
		"wall not:foil":                 {"fut", "old"},
		"is:etched":                     {"fut"},
		"wall sets=4":                   {"fut", "mid", "new", "old"},
		"prints!=4":                     {"one"},
		"prints>1e99 or sets>=1 cn:gr8": {"new"},
	} {
		expect(t, search, find(t, db, "set_code", search, false), want)
	}
}

func TestConditionForProperties(t *testing.T) {
	db := storetest.New(t)
	types := map[string][3]bool{
		"Creature — Elf":                     {true, true, false},
		"Legendary Land":                     {true, false, true},
		"Sorcery // Land":                    {true, true, false},
		"Land // Legendary Creature — Demon": {true, false, true},
		"Land — Town // Instant — Adventure": {true, true, false},
		"Enchantment — Saga":                 {true, true, true},
		"Instant":                            {false, true, false},
		"Token Artifact — Clue":              {true, false, true},
		"Scheme":                             {false, false, false},
	}
	for typeLine := range types {
		cardtest.Insert(t, db, cardtest.New(func(card *cards.ScryfallCard) { card.Name, card.TypeLine = typeLine, typeLine }))
	}
	for index, search := range []string{"is:permanent", "is:SPELL", "is:historic"} {
		want := slices.Sorted(maps.Keys(types))
		want = slices.DeleteFunc(want, func(typeLine string) bool { return !types[typeLine][index] })
		expect(t, search, find(t, db, "type_line", search, false), want)
	}
}

func TestConditionForExtras(t *testing.T) {
	db := storetest.New(t)
	card := func(name, set, layout, typeLine string) cards.ScryfallCard {
		return cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Set, card.SetName, card.Layout, card.TypeLine = name, set, "Middle-earth", layout, typeLine
		})
	}
	const guide, jace, spy, treasure, token, emblem, plane, scheme, art = "Guide", "Jace", "Spy", "Treasure", "Goblin Token",
		"Jace Emblem", "Goblin Plane", "Scheme", "Guide Art"
	cardtest.Insert(t, db,
		card(guide, "ltr", "normal", "Creature — Goblin"), card(jace, "ltr", "normal", "Legendary Planeswalker — Jace"),
		card(spy, "ltr", "normal", "Creature — Cardassian Spy"), card(treasure, "tltr", "token", "Token Artifact — Treasure"),
		card(token, "tltr", "token", "Token Creature — Goblin"), card(emblem, "tltr", "emblem", "Emblem — Jace"),
		card(plane, "opca", "planar", "Plane — Goblin"), card(scheme, "oarc", "scheme", "Ongoing Scheme"),
		card("Jace Token", "tltr", "token", "Token Planeswalker — Jace"), card(art, "altr", "art_series", "Card // Card"),
	)
	for search, want := range map[string][]string{
		"s:tltr":                       {token, emblem, "Jace Token", treasure},
		"s=TLTR t:goblin":              {token},
		"s:ltr,altr":                   {guide, art, jace, spy},
		"s:middle":                     {guide, jace, spy},
		"-s:ltr":                       {},
		"in:tltr":                      {},
		"t:token":                      {token, "Jace Token", treasure},
		"t:Token t:goblin":             {token},
		`t:"goblin token"`:             {token},
		"t:token,emblem":               {token, emblem, "Jace Token", treasure},
		"t:plane":                      {plane},
		"t:planeswalker":               {jace},
		"t:card":                       {art},
		"t:goblin or t:scheme":         {guide, scheme},
		"t:goblin (t:scheme or c:c)":   {guide},
		"treasure t:artifact":          {},
		"goblin":                       {},
		"-t:token":                     {guide, jace, spy},
		"-(t:scheme or t:goblin)":      {jace, spy},
		"-t:emblem t:token t:artifact": {treasure},
		"t:goblin -s:tltr t:plane":     {plane},
		"-t:token include:extras -t:ongoing -s:altr -s:ltr": {plane, emblem},
	} {
		expect(t, search, find(t, db, "name", search, false), want)
	}
}

func TestConditionForEachFormat(t *testing.T) {
	db := storetest.New(t)
	formats := append(slices.Clone(cards.Formats), "future", "historic", "timeless", "gladiator", "penny", "standardbrawl",
		"competitivebrawl", "alchemy", "duel", "predh", "tlr")
	for _, format := range formats {
		cardtest.Insert(t, db, cardtest.New(func(card *cards.ScryfallCard) {
			card.Name, card.Legalities = format, cardtest.Legal(format)
		}))
	}
	cardtest.Insert(t, db, cardtest.New(func(card *cards.ScryfallCard) {
		card.Name = "Tibalt's Trickery"
		card.Legalities = map[string]string{"historic": "banned", "duel": "restricted", "timeless": "not_legal"}
	}))
	for _, format := range formats {
		want := []string{format}
		if format == "duel" {
			want = []string{"Tibalt's Trickery", format}
		}
		expect(t, format, find(t, db, "name", "f:"+format, false), want)
	}
	for _, search := range []string{"banned:Historic", "restricted:duel", "-f:timeless f:DUEL -restricted:historic -f:brawl r:c !\"Tibalt's trickery\""} {
		expect(t, search, find(t, db, "name", search, false), []string{"Tibalt's Trickery"})
	}
}

func TestConditionForOwnData(t *testing.T) {
	db := storetest.New(t)
	sample := cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	alpha, dul := sample[cardtest.AlphaBolt], sample[cardtest.LimDul]
	change(t, db, "INSERT INTO collections (id, name) VALUES (1, 'Trade 100%'), (2, 'TSP')")
	change(t, db, `INSERT INTO entries (collection_id, card_id, finish, language, condition, quantity)
		VALUES (1, $1, 'nonfoil', 'en', 'good', 2), (0, $2, 'foil', 'en', 'good', 1), (2, $1, 'foil', 'en', 'good', 1)`,
		alpha.ID, dul.ID)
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
		{"owned!=0", false, []string{"clu", "lea", "tsp"}},
		{"owned!=3", true, []string{"arb", "blc", "clu", "isd", "tsp"}},
		{"owned<3", true, []string{"arb", "blc", "clu", "isd", "tsp"}},
		{"owned<=1 owned>=1", false, []string{"tsp"}},
		{"owned>=2.5", true, []string{"lea"}},
		{`tag:"Ärger 1"`, false, []string{"clu", "lea"}},
		{`tag:"ÄRGER 1"`, false, []string{"clu", "lea"}},
		{"tag:Ärger", false, []string{}},
		{"col:trade", false, []string{"lea"}},
		{"col:100%", false, []string{"lea"}},
		{"col=trade", false, []string{}},
		{`col="trade 100%"`, false, []string{"lea"}},
		{"col:unsorted", false, []string{"tsp"}},
		{`col:"ohne kollektion"`, false, []string{"tsp"}},
		{"-col:trade -col:unsorted", false, []string{"arb", "blc", "clu", "isd"}},
		{"collection:trade", false, []string{"lea"}},
		{"in:trade", false, []string{"lea"}},
		{"in=trade", false, []string{}},
		{`-in="Trade 100%"`, false, []string{"arb", "blc", "clu", "isd", "tsp"}},
		{"in:tsp", false, []string{"tsp"}},
		{"col:tsp", false, []string{"lea"}},
	} {
		if got := find(t, db, "set_code", test.search, test.isForPrints); !slices.Equal(got, test.want) {
			t.Errorf("%q for prints %t: got %q, want %q", test.search, test.isForPrints, got, test.want)
		}
	}
}
