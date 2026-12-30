package cards

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"math"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/metrics"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	bulkURL            = "https://api.scryfall.com/bulk-data/default-cards"
	setsURL            = "https://api.scryfall.com/sets"
	minShareOfPrevious = 0.5
)

// Importer loads all cards from Scryfall.
type Importer struct {
	db           *pgxpool.Pool
	scryfall     download.Service
	recordPrices func(ctx context.Context) error
	runner       job.Runner
	percent      atomic.Int64

	mu sync.Mutex
	// isSilent hides why the running work fails, because nobody has asked for it.
	isSilent atomic.Bool
}

func NewImporter(
	lifetime context.Context, log *slog.Logger, db *pgxpool.Pool, client *http.Client,
	recordPrices func(ctx context.Context) error,
) *Importer {
	importer := &Importer{
		db:           db,
		scryfall:     download.Service{Name: "Scryfall", Client: client},
		recordPrices: recordPrices,
	}
	importer.runner = job.Runner{Name: "cards", Log: log, Describe: importer.describe, Lifetime: lifetime}
	return importer
}

func (i *Importer) describe(err error) *apperr.Message {
	if i.isSilent.Load() {
		return nil
	}
	return i.scryfall.Describe(err)
}

type ImportStatus struct {
	State    job.State       `json:"state"`
	Percent  int64           `json:"percent"`
	Error    *apperr.Message `json:"error"`
	Cards    int             `json:"cards"`
	DataFrom *string         `json:"dataFrom"`
}

func (i *Importer) Status(ctx context.Context) (ImportStatus, error) {
	// Read first, so that an import that ends right now does not count as finished with the cards from before.
	state, failed := i.runner.State()
	count, err := countCards(ctx, i.db)
	if err != nil {
		return ImportStatus{}, err
	}
	updatedAt, err := store.GetMeta(ctx, i.db, store.CardsUpdatedAt)
	if err != nil {
		return ImportStatus{}, err
	}
	status := ImportStatus{State: state, Percent: i.percent.Load(), Error: failed, Cards: count}
	if updatedAt != "" {
		status.DataFrom = &updatedAt
	}
	return status, nil
}

func (i *Importer) Start() {
	i.start(false, func(ctx context.Context) (int, error) { return i.load(ctx, true) })
}

// Refresh loads new prices at most once a day and answers when that has ended. It leaves the very first import to the
// person. When loading fails, only the log shows it.
func (i *Importer) Refresh(ctx context.Context) error {
	updatedAt, err := store.GetMeta(ctx, i.db, store.CardsUpdatedAt)
	if state, _ := i.runner.State(); err != nil || updatedAt == "" || state == job.Running {
		return err
	}
	from, err := time.Parse(time.RFC3339, updatedAt)
	if err != nil {
		return err
	}
	metrics.CardsFrom(from)
	day := dayAt(from)
	var isRecorded, isIncomplete, hasSets bool
	err = i.db.QueryRow(ctx, `
		SELECT EXISTS (SELECT FROM price_days WHERE day = $1 AND source = 'scryfall'),
		  EXISTS (SELECT FROM meta WHERE key = $2), EXISTS (SELECT FROM sets)`, day, store.CardsIncomplete).
		Scan(&isRecorded, &isIncomplete, &hasSets)
	if err != nil {
		return err
	}
	isOutdated := isIncomplete || day < today()
	if isRecorded && hasSets && !isOutdated {
		return nil
	}
	ended := i.start(true, func(ctx context.Context) (int, error) {
		if !isRecorded {
			if err := i.recordPrices(ctx); err != nil {
				return 0, err
			}
		}
		return i.load(ctx, isOutdated)
	})
	select {
	case <-ended:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (i *Importer) start(isSilent bool, work job.Work) <-chan struct{} {
	i.mu.Lock()
	defer i.mu.Unlock()
	if state, _ := i.runner.State(); !isSilent || state != job.Running {
		i.isSilent.Store(isSilent)
	}
	return i.runner.Start(func(ctx context.Context) (int, error) {
		i.percent.Store(0)
		return work(ctx)
	})
}

// load answers how many cards the new file has.
func (i *Importer) load(ctx context.Context, withCards bool) (int, error) {
	if withCards {
		if count, err := i.loadCards(ctx); err != nil {
			return 0, err
		} else if count > 0 {
			i.loadSets(ctx)
			return count, nil
		}
	}
	has, err := hasSets(ctx, i.db)
	if err == nil && !has {
		i.loadSets(ctx)
	}
	return 0, err
}

// loadSets keeps the old sets when it fails, since the cards are complete without it.
func (i *Importer) loadSets(ctx context.Context) {
	var list struct {
		Data []ScryfallSet `json:"data"`
	}
	if err := i.read(ctx, setsURL, &list); err == nil && len(list.Data) > 0 {
		_ = SaveSets(ctx, i.db, list.Data)
	}
}

func (i *Importer) read(ctx context.Context, address string, answer any) error {
	response, err := i.scryfall.Request(ctx, address)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	return json.NewDecoder(response.Body).Decode(answer)
}

type bulkFile struct {
	UpdatedAt string `json:"updated_at"`
	Address   string `json:"jsonl_download_uri"`
	Size      int64  `json:"compressed_size"`
}

// loadCards answers how many cards the file has, or 0 when it is not new.
func (i *Importer) loadCards(ctx context.Context) (int, error) {
	var bulk bulkFile
	if err := i.read(ctx, bulkURL, &bulk); err != nil {
		return 0, err
	}
	if bulk.Address == "" {
		return 0, apperr.BadRequest("noDownloadLink", nil)
	}
	if isNew, err := i.isNew(ctx, bulk); !isNew || err != nil {
		return 0, err
	}
	file, err := i.scryfall.Open(ctx, bulk.Address, func(received, _ int64) {
		if bulk.Size > 0 {
			i.percent.Store(int64(min(99, math.Round(float64(received)/float64(bulk.Size)*100))))
		}
	})
	if err != nil {
		return 0, err
	}
	defer file.Close()
	var count int64
	err = pgx.BeginFunc(ctx, i.db, func(tx pgx.Tx) (err error) {
		count, err = replaceAll(ctx, tx, file, bulk.UpdatedAt)
		return err
	})
	if err != nil {
		return 0, err
	}
	if from, err := time.Parse(time.RFC3339, bulk.UpdatedAt); err == nil {
		metrics.CardsFrom(from)
	}
	// Without it, broad searches take twice as long. Parallel workers need more shared memory than Docker offers.
	_, _ = i.db.Exec(ctx, "VACUUM (ANALYZE, PARALLEL 0) cards")
	return int(count), i.recordPrices(ctx)
}

func (i *Importer) isNew(ctx context.Context, bulk bulkFile) (bool, error) {
	updatedAt, err := store.GetMeta(ctx, i.db, store.CardsUpdatedAt)
	if err != nil || updatedAt == "" {
		return true, err
	}
	isIncomplete, err := store.GetMeta(ctx, i.db, store.CardsIncomplete)
	if err != nil || isIncomplete != "" {
		return true, err
	}
	if !i.isSilent.Load() || bulk.UpdatedAt == updatedAt {
		return bulk.UpdatedAt != updatedAt, nil
	}
	previous, err := dayOf(updatedAt)
	if err != nil {
		return false, err
	}
	day, err := dayOf(bulk.UpdatedAt)
	return day > previous, err
}

// replaceAll answers how many cards the file has.
func replaceAll(ctx context.Context, tx pgx.Tx, file io.Reader, updatedAt string) (int64, error) {
	_, err := tx.Exec(ctx, "CREATE TEMPORARY TABLE cards_next ON COMMIT DROP AS SELECT "+
		strings.Join(ColumnNames, ", ")+" FROM cards WITH NO DATA")
	if err != nil {
		return 0, err
	}
	count, err := copyCards(ctx, tx, file)
	if err != nil {
		return 0, err
	}
	previous, err := countCards(ctx, tx)
	if err != nil {
		return 0, err
	}
	if count == 0 || float64(count) < float64(previous)*minShareOfPrevious {
		return 0, apperr.BadRequest("incompleteCards", apperr.Params{"cards": count})
	}
	for _, step := range takeOver {
		if _, err := tx.Exec(ctx, step); err != nil {
			return 0, err
		}
	}
	if err := RefreshSetDays(ctx, tx); err != nil {
		return 0, err
	}
	if err := store.SetMeta(ctx, tx, store.CardsUpdatedAt, updatedAt); err != nil {
		return 0, err
	}
	return count, store.DeleteMeta(ctx, tx, store.CardsIncomplete)
}

// copyCards reads one card after the other, because all of them together need more memory than a small server has.
func copyCards(ctx context.Context, tx pgx.Tx, file io.Reader) (int64, error) {
	decoder := json.NewDecoder(file)
	var broken error
	count, err := tx.CopyFrom(ctx, pgx.Identifier{"cards_next"}, ColumnNames, pgx.CopyFromFunc(func() ([]any, error) {
		for {
			var card ScryfallCard
			if err := decoder.Decode(&card); err == io.EOF {
				return nil, nil
			} else if err != nil {
				broken = err
				return nil, err
			}
			if printed, ok := FromScryfall(card); ok {
				return printed.Values(), nil
			}
		}
	}))
	if broken != nil {
		return 0, broken
	}
	return count, err
}

// takeOver are the steps that bring the new cards into the table cards. They write only what has changed. Cards that
// Scryfall has dropped stay when the person has data for them.
var takeOver = []string{
	"ANALYZE cards_next",
	`DELETE FROM cards
	WHERE NOT EXISTS (SELECT FROM cards_next WHERE cards_next.id = cards.id)
	  AND id NOT IN (SELECT card_id FROM kept_cards)`,
	`UPDATE cards_next SET set_day = days.day
	FROM (
	  SELECT set_code, min(released_at) AS day
	  FROM (
	    SELECT set_code, released_at FROM cards_next
	    UNION ALL
	    SELECT set_code, released_at FROM cards
	    WHERE NOT EXISTS (SELECT FROM cards_next WHERE cards_next.id = cards.id)
	  ) AS all_cards
	  GROUP BY set_code
	) AS days
	WHERE days.set_code = cards_next.set_code AND set_day <> days.day`,
	`MERGE INTO cards USING cards_next ON cards_next.id = cards.id
	WHEN MATCHED AND (` + columnsOf("cards") + `) IS DISTINCT FROM (` + columnsOf("cards_next") + `)
	  THEN UPDATE SET (` + strings.Join(ColumnNames, ", ") + `) = ROW (` + columnsOf("cards_next") + `)
	WHEN NOT MATCHED
	  THEN INSERT (` + strings.Join(ColumnNames, ", ") + `) VALUES (` + columnsOf("cards_next") + `)`,
}

func columnsOf(table string) string { return table + "." + strings.Join(ColumnNames, ", "+table+".") }

func countCards(ctx context.Context, db store.DB) (int, error) {
	var count int
	err := db.QueryRow(ctx, "SELECT count(*) FROM cards").Scan(&count)
	return count, err
}

const secondsPerDay = 24 * 60 * 60

func today() int { return dayAt(time.Now()) }

func dayAt(moment time.Time) int { return int(moment.Unix() / secondsPerDay) }

func dayOf(moment string) (int, error) {
	parsed, err := time.Parse(time.RFC3339, moment)
	return dayAt(parsed), err
}
