package cards

import (
	"slices"
	"strings"
)

var (
	// Types are the groups for cards by their type, in the order in which lists show them.
	Types = []string{
		"creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment", "land", "other",
	}
	// TypePriority decides about a card with several types, which is listed under the first of these.
	TypePriority = []string{
		"land", "creature", "planeswalker", "battle", "instant", "sorcery", "artifact", "enchantment",
	}
)

// MainType is the type a card is listed under, taken from its front face.
func MainType(typeLine string) string {
	front, _, _ := strings.Cut(typeLine, " // ")
	words := strings.Split(strings.ToLower(front), " ")
	for _, name := range TypePriority {
		if slices.Contains(words, name) {
			return name
		}
	}
	return "other"
}
