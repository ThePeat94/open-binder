package collections

import (
	"context"
	"errors"

	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// AddPile adds copies under an ID that the device has made up. Nothing happens when the ID is known, so a device that got
// no answer can send its pile again.
func AddPile(ctx context.Context, db store.DB, id pgtype.UUID, copies []Copy) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		added, err := tx.Exec(ctx, "INSERT INTO piles (id, copies) VALUES ($1, $2) ON CONFLICT DO NOTHING", id, copies)
		if err != nil || added.RowsAffected() == 0 {
			return err
		}
		// No device waits that long to send its pile again.
		if _, err := tx.Exec(ctx, "DELETE FROM piles WHERE created_at < now() - interval '1 year'"); err != nil {
			return err
		}
		return addCopies(ctx, tx, copies)
	})
}

// UndoPile takes out what is still there of a pile. It can be repeated too, and its ID stays known.
func UndoPile(ctx context.Context, db store.DB, id pgtype.UUID) error {
	return store.Change(ctx, db, func(tx pgx.Tx) error {
		var copies []Copy
		err := tx.QueryRow(ctx, "SELECT copies FROM piles WHERE id = $1", id).Scan(&copies)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if _, err := removeCopies(ctx, tx, copies); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, "UPDATE piles SET copies = '[]' WHERE id = $1", id)
		return err
	})
}
