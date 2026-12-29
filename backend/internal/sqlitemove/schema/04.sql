CREATE TABLE decks (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  format TEXT,
  built INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
);
CREATE TABLE deck_cards (
  deck_id INTEGER NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  section TEXT NOT NULL CHECK (section IN ('commander', 'main', 'side', 'maybe')),
  card_id TEXT NOT NULL REFERENCES cards (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (deck_id, section, card_id)
) WITHOUT ROWID;
CREATE INDEX deck_cards_card ON deck_cards (card_id);
