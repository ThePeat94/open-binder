package cards

import (
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

type ImageURIs map[string]string

type ScryfallFace struct {
	OracleID       string    `json:"oracle_id,omitempty"`
	Name           string    `json:"name,omitempty"`
	FlavorName     *string   `json:"flavor_name,omitempty"`
	PrintedName    *string   `json:"printed_name,omitempty"`
	ManaCost       string    `json:"mana_cost,omitempty"`
	CMC            *float64  `json:"cmc,omitempty"`
	TypeLine       string    `json:"type_line,omitempty"`
	OracleText     string    `json:"oracle_text,omitempty"`
	Colors         []string  `json:"colors,omitzero"`
	Power          *string   `json:"power,omitempty"`
	Toughness      *string   `json:"toughness,omitempty"`
	Loyalty        *string   `json:"loyalty,omitempty"`
	Artist         *string   `json:"artist,omitempty"`
	IllustrationID string    `json:"illustration_id,omitempty"`
	ImageURIs      ImageURIs `json:"image_uris,omitempty"`
}

// ScryfallCard is one line of the file with all cards from Scryfall.
type ScryfallCard struct {
	ScryfallFace
	ID              string             `json:"id"`
	Layout          string             `json:"layout"`
	Lang            string             `json:"lang"`
	Set             string             `json:"set"`
	SetName         string             `json:"set_name"`
	SetType         string             `json:"set_type"`
	CollectorNumber string             `json:"collector_number"`
	ReleasedAt      string             `json:"released_at"`
	Rarity          string             `json:"rarity"`
	ColorIdentity   []string           `json:"color_identity"`
	Finishes        []string           `json:"finishes"`
	Games           []string           `json:"games"`
	Legalities      map[string]string  `json:"legalities"`
	Prices          map[string]*string `json:"prices,omitempty"`
	Promo           bool               `json:"promo,omitempty"`
	FullArt         bool               `json:"full_art,omitempty"`
	BorderColor     string             `json:"border_color,omitempty"`
	Frame           string             `json:"frame,omitempty"`
	FrameEffects    []string           `json:"frame_effects,omitempty"`
	ImageStatus     string             `json:"image_status,omitempty"`
	ScryfallURI     *string            `json:"scryfall_uri,omitempty"`
	PurchaseURIs    map[string]string  `json:"purchase_uris,omitempty"`
	CardFaces       []ScryfallFace     `json:"card_faces,omitempty"`
}

var (
	extraLayouts = []string{
		"token", "double_faced_token", "emblem", "art_series", "front_card", "planar", "scheme", "vanguard",
	}
	extraSetTypes = []string{"token", "memorabilia", "minigame"}
)

// FromScryfall answers false for cards that were never printed.
func FromScryfall(card ScryfallCard) (Card, bool) {
	var front ScryfallFace
	if len(card.CardFaces) > 0 {
		front = card.CardFaces[0]
	}
	oracleID := firstOf(card.OracleID, front.OracleID)
	if !slices.Contains(card.Games, "paper") || oracleID == "" {
		return Card{}, false
	}
	frontImages, backImages := card.ImageURIs, ImageURIs(nil)
	if frontImages == nil {
		frontImages = front.ImageURIs
		if len(card.CardFaces) > 1 {
			backImages = card.CardFaces[1].ImageURIs
		}
	}
	thumb := firstPointer(frontImages["thumb"], frontImages["small"])
	if card.ImageStatus == "missing" || card.ImageStatus == "placeholder" {
		thumb = nil
	}
	flavorName := flavorNameOf(card)
	colors := card.Colors
	if colors == nil {
		colors = front.Colors
	}
	legalities := card.Legalities
	if legalities == nil {
		legalities = map[string]string{}
	}
	return Card{
		ID:              card.ID,
		OracleID:        oracleID,
		Name:            card.Name,
		SearchName:      NormalizeName(card.Name),
		FlavorName:      flavorName,
		SearchFlavor:    NormalizeName(valueOf(flavorName)),
		IsExtra:         slices.Contains(extraLayouts, card.Layout) || slices.Contains(extraSetTypes, card.SetType),
		SetCode:         card.Set,
		SetName:         card.SetName,
		CollectorNumber: card.CollectorNumber,
		Number:          NumberOf(card.CollectorNumber),
		ReleasedAt:      card.ReleasedAt,
		SetDay:          card.ReleasedAt,
		Rarity:          card.Rarity,
		ManaCost:        card.joined(" // ", func(face ScryfallFace) string { return face.ManaCost }),
		CMC:             valueOf(firstNotNil(card.CMC, front.CMC)),
		TypeLine:        card.joined(" // ", func(face ScryfallFace) string { return face.TypeLine }),
		OracleText:      card.joined("\n//\n", func(face ScryfallFace) string { return face.OracleText }),
		Colors:          ColorMask(colors),
		ColorIdentity:   ColorMask(card.ColorIdentity),
		Power:           firstNotNil(card.Power, front.Power),
		Toughness:       firstNotNil(card.Toughness, front.Toughness),
		Loyalty:         firstNotNil(card.Loyalty, front.Loyalty),
		Artist:          firstNotNil(card.Artist, front.Artist),
		Finishes:        ToFinishes(card.Finishes),
		Legalities:      legalities,
		ImageThumb:      thumb,
		ImageGrid:       firstPointer(frontImages["grid"], frontImages["normal"]),
		ImageFront:      firstPointer(frontImages["display"], frontImages["large"]),
		ImageBack:       firstPointer(backImages["display"], backImages["large"]),
		EUR:             card.price("eur"),
		EURFoil:         card.price("eur_foil"),
		EUREtched:       card.price("eur_etched"),
		ScryfallURL:     card.ScryfallURI,
		CardmarketURL:   firstPointer(card.PurchaseURIs["cardmarket"]),
		IllustrationID:  firstOf(card.IllustrationID, front.IllustrationID, card.ID),
		Look:            lookOf(card),
		HasImage:        frontImages != nil,
		IsEnglish:       card.Lang == "en",
		IsPlain:         !card.Promo && !card.FullArt && card.BorderColor != "borderless" && card.SetType != "promo",
	}, true
}

// joined takes the text of the card itself or, when it has none, the texts of its faces.
func (card ScryfallCard) joined(separator string, text func(ScryfallFace) string) string {
	if own := text(card.ScryfallFace); own != "" {
		return own
	}
	var texts []string
	for _, face := range card.CardFaces {
		if text := text(face); text != "" {
			texts = append(texts, text)
		}
	}
	return strings.Join(texts, separator)
}

func (card ScryfallCard) price(kind string) *float64 {
	price, err := strconv.ParseFloat(valueOf(card.Prices[kind]), 64)
	if err != nil {
		return nil
	}
	return &price
}

// ToFinishes keeps the known finishes, in their usual order.
func ToFinishes(offered []string) []string {
	finishes := []string{}
	for _, finish := range Finishes {
		if slices.Contains(offered, finish) {
			finishes = append(finishes, finish)
		}
	}
	return finishes
}

// flavorNameOf is what is printed on a card as its name when that is not the name in the rules, as on the Godzilla cards.
func flavorNameOf(card ScryfallCard) *string {
	printedOn := func(side ScryfallFace) *string {
		if side.FlavorName == nil && card.Lang == "en" {
			return side.PrintedName
		}
		return side.FlavorName
	}
	name := valueOf(printedOn(card.ScryfallFace))
	if printedOn(card.ScryfallFace) == nil {
		names := make([]string, len(card.CardFaces))
		hasOwn := false
		for index, face := range card.CardFaces {
			printed := valueOf(printedOn(face))
			hasOwn = hasOwn || printed != ""
			names[index] = firstOf(printed, face.Name)
		}
		if hasOwn {
			name = strings.Join(names, " // ")
		}
	}
	if name == "" || NormalizeName(name) == NormalizeName(card.Name) {
		return nil
	}
	return &name
}

var frameLook = map[string]string{"1993": "old", "1997": "old", "future": "future"}

// lookOf is the same for printings that show the same picture at the same place when they share the illustration.
func lookOf(card ScryfallCard) string {
	look := firstOf(frameLook[card.Frame], "modern")
	if card.BorderColor == "borderless" {
		look += " borderless"
	}
	if card.FullArt {
		look += " fullart"
	}
	if slices.Contains(card.FrameEffects, "extendedart") {
		look += " extended"
	}
	if slices.Contains(card.FrameEffects, "showcase") {
		look += " showcase"
	}
	return look
}

var (
	apostrophes = strings.NewReplacer("æ", "ae", "'", "", "’", "")
	notInNames  = regexp.MustCompile(`[^a-z0-9]+`)
)

// NormalizeName makes names comparable, whatever accents and punctuation somebody types.
func NormalizeName(name string) string {
	plain := strings.Map(func(letter rune) rune {
		if unicode.Is(unicode.Diacritic, letter) {
			return -1
		}
		return letter
	}, norm.NFD.String(name))
	return strings.TrimSpace(notInNames.ReplaceAllString(apostrophes.Replace(strings.ToLower(plain)), " "))
}

var (
	originalSet = regexp.MustCompile(`[A-Z].*-`)
	digits      = regexp.MustCompile(`^[a-z]*(\d{1,9})`)
)

// NumberOf is the numeric part of a collector number. The List puts the code of the original set in front (M11-120),
// while some promos start with a year (2020-3).
func NumberOf(collectorNumber string) int {
	own := collectorNumber
	if originalSet.MatchString(own) {
		_, own, _ = strings.Cut(own, "-")
	}
	found := digits.FindStringSubmatch(strings.ToLower(own))
	if found == nil {
		return 0
	}
	number, _ := strconv.Atoi(found[1])
	return number
}

func firstOf(texts ...string) string {
	for _, text := range texts {
		if text != "" {
			return text
		}
	}
	return ""
}

func firstPointer(texts ...string) *string {
	if text := firstOf(texts...); text != "" {
		return &text
	}
	return nil
}

func firstNotNil[T any](values ...*T) *T {
	for _, value := range values {
		if value != nil {
			return value
		}
	}
	return nil
}

func valueOf[T any](value *T) T {
	if value == nil {
		var none T
		return none
	}
	return *value
}
