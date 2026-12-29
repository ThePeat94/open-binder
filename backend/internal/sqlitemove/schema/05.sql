ALTER TABLE cards ADD COLUMN illustration_id TEXT;
ALTER TABLE cards ADD COLUMN look TEXT;
ALTER TABLE cards ADD COLUMN image_thumb TEXT;
CREATE INDEX cards_illustration ON cards (illustration_id, look);
CREATE TABLE artwork_hashes (
  illustration_id TEXT NOT NULL,
  look TEXT NOT NULL,
  hash BLOB NOT NULL,
  PRIMARY KEY (illustration_id, look)
) WITHOUT ROWID;
