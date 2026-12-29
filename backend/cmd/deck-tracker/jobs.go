package main

import (
	"context"
	"log/slog"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cards"
	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
	"github.com/ThePeat94/mtg-deck-tracker/internal/download"
	"github.com/ThePeat94/mtg-deck-tracker/internal/httpapi"
	"github.com/ThePeat94/mtg-deck-tracker/internal/prices"
	"github.com/ThePeat94/mtg-deck-tracker/internal/scan"
)

const pictureRetryDelay = time.Second

// addJobs prepares everything that downloads data, and answers the work that keeps it up to date until ctx ends.
func addJobs(ctx context.Context, cfg config.Config, dependencies *httpapi.Dependencies) (func() error, error) {
	client, err := download.NewClient(cfg.UpstreamURL)
	if err != nil {
		return nil, err
	}
	db := dependencies.DB
	importer := cards.NewImporter(ctx, db, client, func(ctx context.Context) error { return prices.Record(ctx, db) })
	artworks := scan.NewArtworks(ctx, db, client, pictureRetryDelay)
	dependencies.Importer = importer
	dependencies.Backfill = prices.NewBackfill(ctx, db, client)
	dependencies.Artworks = artworks
	dependencies.Scanner = artworks
	dependencies.LocalNames = cards.NewLocalNames(db, client)
	return func() error {
		keepUpToDate(ctx, dependencies.Log, importer, artworks)
		return nil
	}, nil
}

func keepUpToDate(ctx context.Context, log *slog.Logger, importer *cards.Importer, artworks *scan.Artworks) {
	hourly := time.NewTicker(time.Hour)
	defer hourly.Stop()
	for {
		if err := importer.Refresh(ctx); err != nil && ctx.Err() == nil {
			log.Warn("cards and prices were not updated", "error", err)
		}
		if err := artworks.Resume(ctx); err != nil && ctx.Err() == nil {
			log.Warn("the scanner was not updated", "error", err)
		}
		select {
		case <-hourly.C:
		case <-ctx.Done():
			return
		}
	}
}
