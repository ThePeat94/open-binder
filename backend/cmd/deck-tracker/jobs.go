package main

import (
	"context"
	"log/slog"
	"time"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/scan"
)

// keepUpToDate looks for new cards, prices and pictures once an hour until ctx ends.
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
