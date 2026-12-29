package main

import (
	"context"
	"errors"
	"flag"
	"fmt"

	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
	"github.com/ThePeat94/mtg-deck-tracker/internal/sqlitemove"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"golang.org/x/text/language"
	"golang.org/x/text/message"
)

func move(ctx context.Context, cfg config.Config, args []string) error {
	flags := flag.NewFlagSet("move", flag.ContinueOnError)
	replace := flags.Bool("replace", false, "replace the collections and decks that are in the database")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() != 1 {
		return errors.New("usage: deck-tracker move [--replace] <file.db>")
	}
	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()
	moved, err := sqlitemove.Move(ctx, db, flags.Arg(0), sqlitemove.Options{Folder: cfg.DataDir, Replace: *replace})
	if errors.Is(err, sqlitemove.ErrNotEmpty) {
		return fmt.Errorf("%w, add --replace to replace them", err)
	}
	if err != nil {
		return fmt.Errorf("nothing was moved: %w", err)
	}
	message.NewPrinter(language.English).Printf(
		"Moved %d cards in %d collections and %d decks\n", moved.Cards, moved.Collections, moved.Decks)
	return nil
}
