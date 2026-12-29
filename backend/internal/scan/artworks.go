package scan

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/download"
	"github.com/ThePeat94/mtg-deck-tracker/internal/job"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	parallelDownloads = 8
	saveEvery         = 100
	attempts          = 3
	downloadTimeout   = 15 * time.Second
	maxFile           = 5 << 20
	maxFailuresInARow = 24
	startedKey        = "artworks_started"
)

// Artworks collects the hashes of all card pictures and finds cards with them.
type Artworks struct {
	db         *pgxpool.Pool
	scryfall   download.Service
	retryDelay time.Duration
	runner     job.Runner

	mu sync.Mutex
	// running is nil unless pictures are being loaded.
	running *progress
	skipped int

	loading sync.Mutex
	index   *index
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
func NewArtworks(lifetime context.Context, db *pgxpool.Pool, client *http.Client, retryDelay time.Duration) *Artworks {
	pictures := *client
	pictures.CheckRedirect = func(*http.Request, []*http.Request) error { return errors.New("the picture has moved") }
	return &Artworks{
		db: db, scryfall: download.Service{Name: "Scryfall", Client: &pictures}, retryDelay: retryDelay,
		runner: job.Runner{Lifetime: lifetime},
	}
}

func (a *Artworks) Status(ctx context.Context) (any, error) {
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
		return nil, err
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

// Match finds the cards for hashes of the same photo with slightly different corners.
func (a *Artworks) Match(ctx context.Context, hashes []string) (any, error) {
	parsed := make([]Hash, len(hashes))
	for number, text := range hashes {
		hash, err := ParseHash(text)
		if err != nil {
			return nil, apperr.InvalidInput()
		}
		parsed[number] = hash
	}
	index, err := a.loadIndex(ctx)
	if err != nil {
		return nil, err
	}
	return findCards(ctx, a.db, index.nearest(parsed, maxDistance, nearestArtworks))
}

func (a *Artworks) run(ctx context.Context) *apperr.Message {
	err := a.loadPictures(ctx)
	a.mu.Lock()
	a.running = nil
	a.mu.Unlock()
	if err == nil || ctx.Err() != nil {
		return nil
	}
	return a.scryfall.Describe(err)
}

type pendingArtwork struct {
	Artwork
	URL string `db:"image_thumb"`
}

type hashedArtwork struct {
	Artwork
	hash Hash
	err  error
}

func (a *Artworks) loadPictures(ctx context.Context) error {
	pending, err := a.prepare(ctx)
	if err != nil {
		return err
	}
	downloads, stop := context.WithCancel(ctx)
	defer stop()
	var batch []hashedArtwork
	var failed error
	failuresInARow := 0
	for artwork := range a.hashAll(downloads, pending) {
		switch {
		case failed != nil:
		case artwork.err != nil:
			a.mu.Lock()
			a.skipped++
			a.mu.Unlock()
			if failuresInARow++; failuresInARow == maxFailuresInARow {
				failed = apperr.BadRequest("picturesUnreachable", nil)
			}
		default:
			failuresInARow = 0
			if batch = append(batch, artwork); len(batch) == saveEvery {
				failed = a.save(ctx, batch)
				batch = nil
			}
		}
		if failed != nil {
			stop()
		}
	}
	return errors.Join(failed, a.save(ctx, batch))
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

// hashAll loads several pictures at the same time. The channel closes when all were tried or ctx has ended.
func (a *Artworks) hashAll(ctx context.Context, pending []pendingArtwork) <-chan hashedArtwork {
	queue, hashed := make(chan pendingArtwork), make(chan hashedArtwork)
	go func() {
		defer close(queue)
		for _, artwork := range pending {
			select {
			case queue <- artwork:
			case <-ctx.Done():
				return
			}
		}
	}()
	var workers sync.WaitGroup
	for range parallelDownloads {
		workers.Go(func() {
			for artwork := range queue {
				hash, err := a.hash(ctx, artwork.URL)
				hashed <- hashedArtwork{artwork.Artwork, hash, err}
			}
		})
	}
	go func() {
		workers.Wait()
		close(hashed)
	}()
	return hashed
}

func (a *Artworks) hash(ctx context.Context, address string) (Hash, error) {
	parsed, err := url.Parse(address)
	if err != nil {
		return Hash{}, err
	}
	if parsed.Scheme != "https" || !strings.HasSuffix(parsed.Hostname(), ".scryfall.io") {
		return Hash{}, fmt.Errorf("unexpected address of a picture: %s", address)
	}
	for attempt := 1; ; attempt++ {
		file, err := a.download(ctx, address)
		if err == nil {
			return hashPicture(file)
		}
		if !isTemporary(err) || attempt == attempts {
			return Hash{}, err
		}
		select {
		case <-ctx.Done():
			return Hash{}, ctx.Err()
		case <-time.After(a.retryDelay * time.Duration(attempt)):
		}
	}
}

func (a *Artworks) download(ctx context.Context, address string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, downloadTimeout)
	defer cancel()
	response, err := a.scryfall.Request(ctx, address)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	return io.ReadAll(io.LimitReader(response.Body, maxFile))
}

func isTemporary(err error) bool {
	known, ok := apperr.As(err)
	if !ok {
		return false
	}
	status, _ := known.Message.Params["status"].(int)
	return status == http.StatusTooManyRequests || status >= http.StatusInternalServerError
}

func (a *Artworks) save(ctx context.Context, batch []hashedArtwork) error {
	if len(batch) == 0 {
		return nil
	}
	illustrations, looks := make([]string, len(batch)), make([]string, len(batch))
	hashes := make([][]byte, len(batch))
	for number, artwork := range batch {
		illustrations[number], looks[number], hashes[number] = artwork.IllustrationID, artwork.Look, artwork.hash.bytes()
	}
	_, err := a.db.Exec(ctx, `
		INSERT INTO artwork_hashes (illustration_id, look, hash) SELECT * FROM unnest($1::text[], $2::text[], $3::bytea[])
		ON CONFLICT (illustration_id, look) DO UPDATE SET hash = excluded.hash`, illustrations, looks, hashes)
	if err != nil {
		return err
	}
	for _, artwork := range batch {
		a.index.add(artwork.Artwork, artwork.hash)
	}
	a.mu.Lock()
	a.running.hashed += len(batch)
	a.mu.Unlock()
	return nil
}

func (a *Artworks) loadIndex(ctx context.Context) (*index, error) {
	a.loading.Lock()
	defer a.loading.Unlock()
	if a.index != nil {
		return a.index, nil
	}
	rows, err := a.db.Query(ctx, "SELECT illustration_id, look, hash FROM artwork_hashes ORDER BY illustration_id, look")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	loaded := &index{}
	for rows.Next() {
		var artwork Artwork
		var stored []byte
		if err := rows.Scan(&artwork.IllustrationID, &artwork.Look, &stored); err != nil {
			return nil, err
		}
		hash, err := hashFromBytes(stored)
		if err != nil {
			return nil, err
		}
		loaded.add(artwork, hash)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	a.index = loaded
	return loaded, nil
}

func (a *Artworks) needsCardData(ctx context.Context) (bool, error) {
	var needs bool
	err := a.db.QueryRow(ctx, `
		SELECT EXISTS (SELECT FROM meta WHERE key = 'cards_incomplete') OR NOT EXISTS (SELECT FROM cards)`).Scan(&needs)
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
