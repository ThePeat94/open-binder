CREATE TABLE local_names (
  card_id TEXT NOT NULL,
  language TEXT NOT NULL,
  name TEXT,
  checked_at TEXT NOT NULL,
  PRIMARY KEY (card_id, language)
) WITHOUT ROWID;
