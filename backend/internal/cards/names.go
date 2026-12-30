package cards

import (
	"cmp"
	"regexp"
	"slices"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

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

// normalizedSides does the same in PostgreSQL and answers "fire | ice" for a card with two sides.
const normalizedSides = `trim(regexp_replace(lower(replace(replace(regexp_replace(
	normalize(replace(%s, ' // ', ' | '), NFD), '[\u0300-\u036f''’]', '', 'g'), 'Æ', 'ae'), 'æ', 'ae')),
	'[^a-z0-9|]+', ' ', 'g'))`

type nameIndex struct {
	inOrder []string
	cards   map[string][]string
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
