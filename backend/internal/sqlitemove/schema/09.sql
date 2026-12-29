ALTER TABLE collections ADD COLUMN color TEXT NOT NULL DEFAULT 'gray';
ALTER TABLE collections ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE collections ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE collections ADD COLUMN cover_card_id TEXT REFERENCES cards (id);
UPDATE collections SET color =
  CASE (SELECT count(*) FROM collections AS other WHERE other.id != 0 AND other.id < collections.id) % 8
    WHEN 0 THEN 'teal' WHEN 1 THEN 'amber' WHEN 2 THEN 'blue' WHEN 3 THEN 'orange'
    WHEN 4 THEN 'red' WHEN 5 THEN 'green' WHEN 6 THEN 'violet' ELSE 'pink'
  END
  WHERE id != 0;
ALTER TABLE decks ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE decks ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
ALTER TABLE decks ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE decks ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
ALTER TABLE decks ADD COLUMN cover_card_id TEXT REFERENCES cards (id);
