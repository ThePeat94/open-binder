ALTER TABLE cards ADD COLUMN flavor_name TEXT;
ALTER TABLE cards ADD COLUMN search_flavor TEXT NOT NULL DEFAULT '';
INSERT INTO meta SELECT 'cards_incomplete', 'yes' WHERE EXISTS (SELECT 1 FROM cards);
