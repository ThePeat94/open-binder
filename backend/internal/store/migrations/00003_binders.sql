-- +goose Up

-- These are left when a backup from before them has replaced the other tables.
DROP TABLE IF EXISTS binders;

-- How the pages of a collection look as a binder. The row of a deleted collection stays, because undo brings the
-- collection back under the same ID.
CREATE TABLE binders (collection_id integer PRIMARY KEY, settings jsonb NOT NULL);
