DROP INDEX cards_set;
CREATE INDEX cards_set ON cards (set_code, released_at);
CREATE VIEW set_days AS SELECT set_code, min(released_at) AS set_day FROM cards GROUP BY set_code;
