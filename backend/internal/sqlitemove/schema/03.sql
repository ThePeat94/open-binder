CREATE TABLE price_days (day INTEGER PRIMARY KEY, source TEXT NOT NULL);
CREATE TABLE price_history (card_id TEXT PRIMARY KEY, nonfoil BLOB, foil BLOB, etched BLOB);
