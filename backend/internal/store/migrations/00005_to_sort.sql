-- +goose Up

-- How many of the copies still have to go to their place in the binder of the user.
ALTER TABLE entries ADD COLUMN IF NOT EXISTS to_sort integer NOT NULL DEFAULT 0
  CHECK (to_sort BETWEEN 0 AND quantity);
