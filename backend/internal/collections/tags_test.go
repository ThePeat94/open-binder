package collections_test

import (
	"testing"

	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/collections"
)

func (b *box) tag(name string, cardIDs ...string) []collections.TagChange {
	b.t.Helper()
	return b.changeTags(collections.TagChange{Tag: name, IsSet: true, CardIDs: cardIDs})
}

func (b *box) changeTags(changes ...collections.TagChange) []collections.TagChange {
	b.t.Helper()
	return must(collections.ChangeTags(b.t.Context(), b.db, changes))
}

func (b *box) tagNames() []string {
	b.t.Helper()
	names := []string{}
	for _, tag := range must(collections.ListTags(b.t.Context(), b.db)) {
		names = append(names, tag.Name)
	}
	return names
}

func (b *box) taggedWith(name string) []string {
	b.t.Helper()
	return b.texts(`
		SELECT DISTINCT cards.name FROM cards JOIN card_tags USING (oracle_id) JOIN tags ON tags.id = tag_id
		WHERE tags.name = $1 ORDER BY 1`, name)
}

func TestSetCardTags(t *testing.T) {
	b := newBox(t)
	set := func(names ...string) []string {
		return must(collections.SetCardTags(t.Context(), b.db, "oracle-Lightning Bolt", names))
	}
	equal(t, set("Trade", "trade", "Burn"), []string{"Burn", "Trade"})
	equal(t, b.taggedWith("Trade"), []string{"Lightning Bolt"})
	equal(t, set("Burn"), []string{"Burn"})
	equal(t, b.tagNames(), []string{"Burn"})
	equal(t, must(collections.CardTags(t.Context(), b.db, "oracle-Lightning Bolt")), []string{"Burn"})
	equal(t, set(), []string{})
	equal(t, b.tagNames(), []string{})
}

func TestListTags(t *testing.T) {
	b := newBox(t)
	b.add(collections.Unsorted, b.bolt, 3)
	b.add(collections.Unsorted, b.bolt, 1, foil)
	b.tag("Trade", b.alphaBolt, b.ring, b.delver)
	equal(t, must(collections.ListTags(t.Context(), b.db)), []collections.Tag{{Name: "Trade", Cards: 4, Missing: 2}})
}

func TestChangeTags(t *testing.T) {
	b := newBox(t)
	b.tag("Trade", b.bolt)
	shared := func() []collections.SharedTag {
		return must(collections.SharedTags(t.Context(), b.db, []string{b.bolt, b.ring}))
	}
	equal(t, shared(), []collections.SharedTag{{Name: "Trade", IsOnAll: false}})
	done := b.changeTags(
		collections.TagChange{Tag: "trade", IsSet: true, CardIDs: []string{b.bolt, b.ring, "unknown"}},
		collections.TagChange{Tag: "Burn", IsSet: true, CardIDs: []string{b.bolt}},
		collections.TagChange{Tag: "Nothing", IsSet: false, CardIDs: []string{b.bolt}},
	)
	equal(t, done, []collections.TagChange{
		{Tag: "trade", IsSet: true, CardIDs: []string{b.ring}}, {Tag: "Burn", IsSet: true, CardIDs: []string{b.bolt}},
	})
	equal(t, shared(), []collections.SharedTag{{Name: "Burn", IsOnAll: false}, {Name: "Trade", IsOnAll: true}})

	for index := range done {
		done[index].IsSet = !done[index].IsSet
	}
	b.changeTags(done...)
	equal(t, b.tagNames(), []string{"Trade"})
	equal(t, b.taggedWith("Trade"), []string{"Lightning Bolt"})
}

func TestTagsBelongToTheCard(t *testing.T) {
	b := newBox(t)
	first, second := cardtest.Named("Counterspell"), cardtest.Named("Counterspell")
	b.insert(first, second)
	both := []string{second.ID, first.ID}
	equal(t, b.tag("Blue", both...), []collections.TagChange{{Tag: "Blue", IsSet: true, CardIDs: both[:1]}})
	equal(t, must(collections.SharedTags(t.Context(), b.db, both)), []collections.SharedTag{{Name: "Blue", IsOnAll: true}})
	equal(t, b.tag("Trade", b.ring, second.ID, first.ID, b.ring, b.bolt), []collections.TagChange{
		{Tag: "Trade", IsSet: true, CardIDs: []string{b.ring, second.ID, b.bolt}},
	})
}

func TestRenameTag(t *testing.T) {
	b := newBox(t)
	b.tag("trade", b.bolt, b.ring)
	b.tag("For sale", b.bolt, b.delver)
	rename := func(name, newName string) error { return collections.RenameTag(t.Context(), b.db, name, newName) }
	equal(t, rename("trade", "Trade"), nil)
	equal(t, b.tagNames(), []string{"For sale", "Trade"})
	equal(t, rename("For sale", "trade"), nil)
	equal(t, b.tagNames(), []string{"trade"})
	equal(t, b.taggedWith("trade"), []string{"Delver of Secrets // Insectile Aberration", "Lightning Bolt", "Sol Ring"})
	fails(t, rename("For sale", "Sold"), "tagGone")
}

func TestDeleteTag(t *testing.T) {
	b := newBox(t)
	b.tag("Trade", b.bolt)
	b.tag("Burn", b.bolt)
	equal(t, collections.DeleteTag(t.Context(), b.db, "TRADE"), nil)
	equal(t, b.tagNames(), []string{"Burn"})
	equal(t, b.taggedWith("Burn"), []string{"Lightning Bolt"})
	fails(t, collections.DeleteTag(t.Context(), b.db, "Trade"), "tagGone")
}
