-- +goose Up

-- These are left when a backup from before them has replaced the other tables.
DROP TABLE IF EXISTS collection_days;
DROP FUNCTION IF EXISTS count_cards;

-- How many cards came into a collection or left it on a day. Added up, they are its size. The rows of a deleted
-- collection stay, because its cards were part of the total until then.
CREATE TABLE collection_days (
  collection_id integer NOT NULL,
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  change integer NOT NULL,
  PRIMARY KEY (collection_id, day)
);
INSERT INTO collection_days (collection_id, day, change)
  SELECT collection_id, (added_at AT TIME ZONE 'UTC')::date, sum(quantity) FROM entries GROUP BY 1, 2;

-- Counts every change of the entries on today, no matter which statement makes it.
-- +goose StatementBegin
CREATE FUNCTION count_cards() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    INSERT INTO collection_days (collection_id, change) SELECT collection_id, -sum(quantity) FROM removed GROUP BY 1
    ON CONFLICT (collection_id, day) DO UPDATE SET change = collection_days.change + excluded.change;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    INSERT INTO collection_days (collection_id, change) SELECT collection_id, sum(quantity) FROM added GROUP BY 1
    ON CONFLICT (collection_id, day) DO UPDATE SET change = collection_days.change + excluded.change;
  END IF;
  RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER count_added AFTER INSERT ON entries
  REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION count_cards();
CREATE TRIGGER count_removed AFTER DELETE ON entries
  REFERENCING OLD TABLE AS removed FOR EACH STATEMENT EXECUTE FUNCTION count_cards();
CREATE TRIGGER count_changed AFTER UPDATE ON entries
  REFERENCING OLD TABLE AS removed NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION count_cards();
