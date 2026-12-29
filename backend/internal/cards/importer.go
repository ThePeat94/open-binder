package cards

import (
	"context"
	"encoding/json"
	"io"
	"math"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	bulkURL            = "https://api.scryfall.com/bulk-data/default-cards"
	setsURL            = "https://api.scryfall.com/sets"
	minShareOfPrevious = 0.5

	updatedAtKey = "cards_updated_at"
	// incompleteKey is set when an update of the app needs more data about the cards.
	incompleteKey = "cards_incomplete"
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
	lifetime context.Context, db *pgxpool.Pool, client *http.Client, recordPrices func(ctx context.Context) error,
) *Importer {
	return &Importer{
		db:           db,
		scryfall:     download.Service{Name: "Scryfall", Client: client},
		recordPrices: recordPrices,
		runner:       job.Runner{Lifetime: lifetime},
	}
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
	updatedAt, err := store.GetMeta(ctx, i.db, updatedAtKey)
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
	i.start(false, func(ctx context.Context) error { return i.load(ctx, true) })
}

// Refresh loads new prices at most once a day and answers when that has ended. It leaves the very first import to the
// person. The status does not show it when a refresh fails.
func (i *Importer) Refresh(ctx context.Context) error {
	updatedAt, err := store.GetMeta(ctx, i.db, updatedAtKey)
	if state, _ := i.runner.State(); err != nil || updatedAt == "" || state == job.Running {
		return err
	}
	day, err := dayOf(updatedAt)
	if err != nil {
		return err
	}
	var isRecorded, isIncomplete, hasSets bool
	err = i.db.QueryRow(ctx, `
		SELECT EXISTS (SELECT FROM price_days WHERE day = $1 AND source = 'scryfall'),
		  EXISTS (SELECT FROM meta WHERE key = $2), EXISTS (SELECT FROM sets)`, day, incompleteKey).
		Scan(&isRecorded, &isIncomplete, &hasSets)
	if err != nil {
		return err
	}
	isOutdated := isIncomplete || day < today()
	if isRecorded && hasSets && !isOutdated {
		return nil
	}
	var failed error
	ended := i.start(true, func(ctx context.Context) error {
		if !isRecorded {
			failed = i.recordPrices(ctx)
		}
		if failed == nil {
			failed = i.load(ctx, isOutdated)
		}
		return failed
	})
	select {
	case <-ended:
		return failed
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (i *Importer) start(isSilent bool, work func(ctx context.Context) error) <-chan struct{} {
	i.mu.Lock()
	defer i.mu.Unlock()
	if state, _ := i.runner.State(); !isSilent || state != job.Running {
		i.isSilent.Store(isSilent)
	}
	return i.runner.Start(func(ctx context.Context) *apperr.Message {
		i.percent.Store(0)
		if err := work(ctx); err != nil && !i.isSilent.Load() {
			return i.scryfall.Describe(err)
		}
		return nil
	})
}

func (i *Importer) load(ctx context.Context, withCards bool) error {
	if withCards {
		if hasNew, err := i.loadCards(ctx); err != nil {
			return err
		} else if hasNew {
			i.loadSets(ctx)
			return nil
		}
	}
	has, err := hasSets(ctx, i.db)
	if err == nil && !has {
		i.loadSets(ctx)
	}
	return err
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

// loadCards answers whether there were new cards.
func (i *Importer) loadCards(ctx context.Context) (bool, error) {
	var bulk bulkFile
	if err := i.read(ctx, bulkURL, &bulk); err != nil {
		return false, err
	}
	if bulk.Address == "" {
		return false, apperr.BadRequest("noDownloadLink", nil)
	}
	if isNew, err := i.isNew(ctx, bulk); !isNew || err != nil {
		return false, err
	}
	file, err := i.scryfall.Open(ctx, bulk.Address, func(received, _ int64) {
		if bulk.Size > 0 {
			i.percent.Store(int64(min(99, math.Round(float64(received)/float64(bulk.Size)*100))))
		}
	})
	if err != nil {
		return false, err
	}
	defer file.Close()
	err = pgx.BeginFunc(ctx, i.db, func(tx pgx.Tx) error { return replaceAll(ctx, tx, file, bulk.UpdatedAt) })
	if err != nil {
		return false, err
	}
	// Without it, broad searches take twice as long. Parallel workers need more shared memory than Docker offers.
	_, _ = i.db.Exec(ctx, "VACUUM (ANALYZE, PARALLEL 0) cards")
	return true, i.recordPrices(ctx)
}

func (i *Importer) isNew(ctx context.Context, bulk bulkFile) (bool, error) {
	updatedAt, err := store.GetMeta(ctx, i.db, updatedAtKey)
	if err != nil || updatedAt == "" {
		return true, err
	}
	isIncomplete, err := store.GetMeta(ctx, i.db, incompleteKey)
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

func replaceAll(ctx context.Context, tx pgx.Tx, file io.Reader, updatedAt string) error {
	_, err := tx.Exec(ctx, "CREATE TEMPORARY TABLE cards_next ON COMMIT DROP AS SELECT "+
		strings.Join(ColumnNames, ", ")+" FROM cards WITH NO DATA")
	if err != nil {
		return err
	}
	count, err := copyCards(ctx, tx, file)
	if err != nil {
		return err
	}
	previous, err := countCards(ctx, tx)
	if err != nil {
		return err
	}
	if count == 0 || float64(count) < float64(previous)*minShareOfPrevious {
		return apperr.BadRequest("incompleteCards", apperr.Params{"cards": count})
	}
	for _, step := range takeOver {
		if _, err := tx.Exec(ctx, step); err != nil {
			return err
		}
	}
	if err := RefreshSetDays(ctx, tx); err != nil {
		return err
	}
	if err := store.SetMeta(ctx, tx, updatedAtKey, updatedAt); err != nil {
		return err
	}
	return store.DeleteMeta(ctx, tx, incompleteKey)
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

func today() int { return int(time.Now().Unix() / secondsPerDay) }

func dayOf(moment string) (int, error) {
	parsed, err := time.Parse(time.RFC3339, moment)
	return int(parsed.Unix() / secondsPerDay), err
}
