CREATE TABLE collections (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  collection_id INTEGER NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
  card_id TEXT NOT NULL REFERENCES cards (id),
  finish TEXT NOT NULL,
  language TEXT NOT NULL,
  condition TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  UNIQUE (collection_id, card_id, finish, language, condition)
);
CREATE INDEX entries_card ON entries (card_id);
CREATE VIEW owned_prints AS
  SELECT card_id, sum(quantity) AS quantity FROM entries GROUP BY card_id;
CREATE VIEW owned_cards AS
  SELECT cards.oracle_id, sum(entries.quantity) AS quantity
  FROM entries JOIN cards ON cards.id = entries.card_id GROUP BY cards.oracle_id;
CREATE TABLE tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE card_tags (
  oracle_id TEXT NOT NULL,
  tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (oracle_id, tag_id)
) WITHOUT ROWID;
CREATE INDEX card_tags_tag ON card_tags (tag_id);
