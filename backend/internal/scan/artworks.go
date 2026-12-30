package scan

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	saveEvery         = 100
	maxFailuresInARow = 24
	startedKey        = "artworks_started"
)

// Artworks collects the hashes of all card pictures and finds cards with them.
type Artworks struct {
	db         *pgxpool.Pool
	scryfall   download.Service
	retryDelay time.Duration
	runner     job.Runner

	// mu guards running and skipped.
	mu sync.Mutex
	// running is nil unless pictures are being loaded.
	running *progress
	skipped int

	// indexLock makes sure that the index is only loaded once.
	indexLock sync.Mutex
	index     *index
}

type progress struct{ artworks, hashed int }

type Status struct {
	State    job.State       `json:"state"`
	Percent  int             `json:"percent"`
	Error    *apperr.Message `json:"error"`
	Artworks int             `json:"artworks"`
	Hashed   int             `json:"hashed"`
	// Skipped pictures could not be loaded in the latest run. The next run tries them again.
	Skipped       int  `json:"skipped"`
	NeedsCardData bool `json:"needsCardData"`
}

// NewArtworks works until lifetime ends. It waits retryDelay before it asks again for a picture.
func NewArtworks(
	lifetime context.Context, log *slog.Logger, db *pgxpool.Pool, client *http.Client, retryDelay time.Duration,
) *Artworks {
	pictures := *client
	pictures.CheckRedirect = func(*http.Request, []*http.Request) error { return errors.New("the picture has moved") }
	scryfall := download.Service{Name: "Scryfall", Client: &pictures}
	return &Artworks{
		db: db, scryfall: scryfall, retryDelay: retryDelay,
		runner: job.Runner{Name: "pictures", Log: log, Describe: scryfall.Describe, Lifetime: lifetime},
	}
}

func (a *Artworks) Status(ctx context.Context) (Status, error) {
	state, failed := a.runner.State()
	a.mu.Lock()
	running, skipped := a.running, a.skipped
	var current progress
	if running != nil {
		current = *running
	}
	a.mu.Unlock()

	needsCardData, err := a.needsCardData(ctx)
	if err == nil && running == nil {
		current, err = a.count(ctx)
	}
	if err != nil {
		return Status{}, err
	}
	status := Status{
		State: state, Error: failed, Artworks: current.artworks, Hashed: current.hashed, Skipped: skipped,
		NeedsCardData: needsCardData,
	}
	if current.artworks > 0 {
		status.Percent = current.hashed * 100 / current.artworks
	}
	return status, nil
}

// Start loads the pictures that have no hash yet.
func (a *Artworks) Start() { a.runner.Start(a.run) }

// Resume goes on after a restart and adds new cards, but leaves the very first start to the person. It returns when all
// pictures were tried.
func (a *Artworks) Resume(ctx context.Context) error {
	state, _ := a.runner.State()
	if state == job.Running {
		return nil
	}
	needsCardData, err := a.needsCardData(ctx)
	if err != nil || needsCardData {
		return err
	}
	started, err := store.GetMeta(ctx, a.db, startedKey)
	if err != nil || started == "" {
		return err
	}
	current, err := a.count(ctx)
	if err != nil {
		return err
	}
	a.mu.Lock()
	missing := current.artworks - current.hashed - a.skipped
	a.mu.Unlock()
	if state == job.Failed || missing > 0 {
		<-a.runner.Start(a.run)
	}
	return nil
}

func (a *Artworks) run(ctx context.Context) (int, error) {
	count, err := a.loadPictures(ctx)
	a.mu.Lock()
	a.running = nil
	a.mu.Unlock()
	return count, err
}

// loadPictures answers how many pictures the scanner knows now that it did not know before.
func (a *Artworks) loadPictures(ctx context.Context) (int, error) {
	pending, err := a.prepare(ctx)
	if err != nil {
		return 0, err
	}
	downloads, stop := context.WithCancel(ctx)
	defer stop()
	var batch []hashedArtwork
	var failed error
	count, failuresInARow := 0, 0
	for artwork := range a.hashAll(downloads, pending) {
		switch {
		case failed != nil:
			// The workers can only end when the rest of the channel is read.
		case artwork.err != nil:
			a.mu.Lock()
			a.skipped++
			a.mu.Unlock()
			if failuresInARow++; failuresInARow == maxFailuresInARow {
				failed = apperr.BadRequest("picturesUnreachable", nil)
			}
		default:
			failuresInARow = 0
			count++
			if batch = append(batch, artwork); len(batch) == saveEvery {
				failed = a.save(ctx, batch)
				batch = nil
			}
		}
		if failed != nil {
			stop()
		}
	}
	return count, errors.Join(failed, a.save(ctx, batch))
}

// prepare answers the artworks without a hash, the newest cards first.
func (a *Artworks) prepare(ctx context.Context) ([]pendingArtwork, error) {
	needsCardData, err := a.needsCardData(ctx)
	if err != nil {
		return nil, err
	}
	if needsCardData {
		return nil, apperr.Conflict("updateCardsFirst", nil)
	}
	if err := store.SetMeta(ctx, a.db, startedKey, "true"); err != nil {
		return nil, err
	}
	if _, err := a.loadIndex(ctx); err != nil {
		return nil, err
	}
	current, err := a.count(ctx)
	if err != nil {
		return nil, err
	}
	a.mu.Lock()
	a.running, a.skipped = &current, 0
	a.mu.Unlock()

	rows, err := a.db.Query(ctx, `
		SELECT illustration_id, look, image_thumb
		FROM (
			SELECT DISTINCT ON (illustration_id, look) illustration_id, look, image_thumb, released_at
			FROM cards WHERE image_thumb IS NOT NULL
			ORDER BY illustration_id, look, is_english DESC, is_plain DESC, released_at DESC, id DESC
		) AS artworks LEFT JOIN artwork_hashes USING (illustration_id, look)
		WHERE hash IS NULL ORDER BY released_at DESC, illustration_id, look`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[pendingArtwork])
}

func (a *Artworks) needsCardData(ctx context.Context) (bool, error) {
	var needs bool
	err := a.db.QueryRow(ctx, "SELECT EXISTS (SELECT FROM meta WHERE key = $1) OR NOT EXISTS (SELECT FROM cards)",
		store.CardsIncomplete).Scan(&needs)
	return needs, err
}

func (a *Artworks) count(ctx context.Context) (progress, error) {
	var current progress
	err := a.db.QueryRow(ctx, `
		SELECT count(*), count(hash)
		FROM (SELECT DISTINCT illustration_id, look FROM cards WHERE image_thumb IS NOT NULL) AS artworks
		LEFT JOIN artwork_hashes USING (illustration_id, look)`).Scan(&current.artworks, &current.hashed)
	return current, err
}
