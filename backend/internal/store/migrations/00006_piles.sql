-- +goose Up

-- These are left when a backup from before them has replaced the other tables.
DROP TABLE IF EXISTS piles;

-- Cards that were added together, under an ID that the device has made up. The same ID counts only once, so the device can
-- send a pile again when it got no answer. The copies are what undo takes out. After that, there are none.
CREATE TABLE piles (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  copies jsonb NOT NULL
);
