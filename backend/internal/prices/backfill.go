package prices

import (
	"context"
	"log/slog"
	"math"
	"net/http"
	"slices"
	"sync/atomic"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/jackc/pgx/v5/pgxpool"
)

const backfillDays = 90

// Backfill adds the prices of the last 90 days from MTGJSON. Days that this app has recorded itself stay as they are.
type Backfill struct {
	db      *pgxpool.Pool
	mtgjson download.Service
	runner  job.Runner
	percent atomic.Int64
}

func NewBackfill(lifetime context.Context, log *slog.Logger, db *pgxpool.Pool, client *http.Client) *Backfill {
	mtgjson := download.Service{Name: "MTGJSON", Client: client}
	return &Backfill{
		db:      db,
		mtgjson: mtgjson,
		runner:  job.Runner{Name: "prices", Log: log, Describe: mtgjson.Describe, Lifetime: lifetime},
	}
}

type BackfillStatus struct {
	State   job.State       `json:"state"`
	Percent int64           `json:"percent"`
	Error   *apperr.Message `json:"error"`
	// From is the first day with prices.
	From *string `json:"from"`
	// MissingDays are days without prices in the 90 days before the latest one.
	MissingDays int `json:"missingDays"`
}

func (b *Backfill) Status(ctx context.Context) (BackfillStatus, error) {
	// Read first, so that a job that ends right now does not count as finished with the days from before.
	state, failed := b.runner.State()
	recorded, err := readRecordedDays(ctx, b.db)
	if err != nil {
		return BackfillStatus{}, err
	}
	status := BackfillStatus{State: state, Percent: b.percent.Load(), Error: failed}
	if len(recorded.own) > 0 {
		status.From = new(toDate(slices.Min(recorded.known)))
		status.MissingDays = backfillDays
		for _, day := range recorded.known {
			if day >= recorded.latest-backfillDays && day < recorded.latest {
				status.MissingDays--
			}
		}
	}
	return status, nil
}

func (b *Backfill) Start() {
	b.runner.Start(func(ctx context.Context) (int, error) {
		b.percent.Store(0)
		return b.load(ctx)
	})
}

// load answers how many cards got prices.
func (b *Backfill) load(ctx context.Context) (int, error) {
	recorded, err := readRecordedDays(ctx, b.db)
	if err != nil {
		return 0, err
	}
	if len(recorded.own) == 0 {
		return 0, apperr.BadRequest("loadCardsFirst", nil)
	}
	scryfallIDs, err := b.loadScryfallIDs(ctx)
	if err != nil {
		return 0, err
	}
	file, err := b.mtgjson.Open(ctx, pricesURL, func(received, size int64) {
		if size > 0 {
			b.percent.Store(int64(min(99, math.Round(float64(received)/float64(size)*100))))
		}
	})
	if err != nil {
		return 0, err
	}
	defer file.Close()

	fill := &filler{db: b.db, recorded: recorded, cardsPerDay: map[int]int{}, done: map[string]bool{}}
	err = readCardPrices(file, func(uuid string, card cardPrices) error {
		id := scryfallIDs[uuid]
		prices, ok := card.inEuros()
		if !ok || id == "" || fill.done[id] {
			return nil
		}
		return fill.add(ctx, id, prices)
	})
	if err != nil {
		return 0, err
	}
	return len(fill.done), fill.finish(ctx)
}

func (b *Backfill) loadScryfallIDs(ctx context.Context) (map[string]string, error) {
	file, err := b.mtgjson.Open(ctx, identifiersURL, nil)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return readScryfallIDs(file)
}
