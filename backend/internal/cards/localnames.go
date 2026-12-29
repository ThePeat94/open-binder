package cards

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/download"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const localNameTimeout = 10 * time.Second

// LocalNames knows the names that are printed on cards in other languages. The daily file of Scryfall only has English
// cards, so every other name is asked for once and then kept.
type LocalNames struct {
	db       *pgxpool.Pool
	scryfall download.Service

	mu      sync.Mutex
	running map[localNameKey]*localNameSearch

	// turn lets only one request at a time go to Scryfall, and not before next.
	turn sync.Mutex
	next time.Time
	// Scryfall asks for breaks between requests, and for longer ones after a search.
	pauseAfterCard, pauseAfterSearch time.Duration
}

type localNameKey struct{ cardID, language string }

type localNameSearch struct {
	ended chan struct{}
	name  *string
	err   error
}

func NewLocalNames(db *pgxpool.Pool, client *http.Client) *LocalNames {
	scryfall := download.Service{Name: "Scryfall", Client: client}
	return &LocalNames{
		db: db, scryfall: scryfall, running: map[localNameKey]*localNameSearch{},
		pauseAfterCard: 100 * time.Millisecond, pauseAfterSearch: 500 * time.Millisecond,
	}
}

// Find answers nil when Scryfall does not know the name.
func (l *LocalNames) Find(ctx context.Context, cardID, language string) (*string, error) {
	if language == "en" {
		return nil, nil
	}
	search := l.search(ctx, localNameKey{cardID, language})
	select {
	case <-search.ended:
		return search.name, search.err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// search goes on when the person who asked first has left, because others may wait for the same name.
func (l *LocalNames) search(ctx context.Context, key localNameKey) *localNameSearch {
	l.mu.Lock()
	defer l.mu.Unlock()
	if search := l.running[key]; search != nil {
		return search
	}
	search := &localNameSearch{ended: make(chan struct{})}
	l.running[key] = search
	go func() {
		search.name, search.err = l.readOrLoad(context.WithoutCancel(ctx), key)
		l.mu.Lock()
		delete(l.running, key)
		l.mu.Unlock()
		close(search.ended)
	}()
	return search
}

func (l *LocalNames) readOrLoad(ctx context.Context, key localNameKey) (*string, error) {
	var known *string
	// Scryfall may add a missing name later.
	err := l.db.QueryRow(ctx, `
		SELECT name FROM local_names
		WHERE card_id = $1 AND language = $2 AND (name IS NOT NULL OR checked_at > now() - interval '30 days')`,
		key.cardID, key.language).Scan(&known)
	if errors.Is(err, pgx.ErrNoRows) {
		return l.loadAndKeep(ctx, key)
	}
	return known, err
}

func (l *LocalNames) loadAndKeep(ctx context.Context, key localNameKey) (*string, error) {
	var oracleID, setCode, number string
	err := l.db.QueryRow(ctx, "SELECT oracle_id, set_code, collector_number FROM cards WHERE id = $1", key.cardID).
		Scan(&oracleID, &setCode, &number)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("unknownCard")
	}
	if err != nil {
		return nil, err
	}
	name, err := l.load(ctx, oracleID, setCode, number, key.language)
	if err != nil {
		return nil, &apperr.Error{Message: *l.scryfall.Describe(err), Status: http.StatusBadGateway}
	}
	_, err = l.db.Exec(ctx, `
		INSERT INTO local_names (card_id, language, name, checked_at) VALUES ($1, $2, $3, now())
		ON CONFLICT (card_id, language) DO UPDATE SET name = excluded.name, checked_at = excluded.checked_at`,
		key.cardID, key.language, name)
	return name, err
}

// load asks for the same printing first and then for any other one of the card.
func (l *LocalNames) load(ctx context.Context, oracleID, setCode, number, language string) (*string, error) {
	l.turn.Lock()
	defer l.turn.Unlock()
	var same ScryfallCard
	address := "https://api.scryfall.com/cards/" + setCode + "/" + url.PathEscape(number) + "/" + language
	if err := l.ask(ctx, address, l.pauseAfterCard, &same); err != nil {
		return nil, err
	}
	if name := printedNameOf(same); name != nil {
		return name, nil
	}
	query := url.Values{"q": {"oracleid:" + oracleID + " lang:" + language}, "unique": {"prints"}}
	var others struct {
		Data []ScryfallCard `json:"data"`
	}
	err := l.ask(ctx, "https://api.scryfall.com/cards/search?"+query.Encode(), l.pauseAfterSearch, &others)
	if err != nil {
		return nil, err
	}
	for _, other := range others.Data {
		if name := printedNameOf(other); name != nil {
			return name, nil
		}
	}
	return nil, nil
}

// ask leaves answer empty when Scryfall has nothing at this address.
func (l *LocalNames) ask(ctx context.Context, address string, pause time.Duration, answer any) error {
	time.Sleep(time.Until(l.next))
	defer func() { l.next = time.Now().Add(pause) }()
	ctx, cancel := context.WithTimeout(ctx, localNameTimeout)
	defer cancel()
	response, err := l.scryfall.Request(ctx, address)
	if failed, ok := apperr.As(err); ok && failed.Message.Params["status"] == http.StatusNotFound {
		return nil
	}
	if err != nil {
		return err
	}
	defer response.Body.Close()
	return json.NewDecoder(response.Body).Decode(answer)
}

func printedNameOf(card ScryfallCard) *string {
	if valueOf(card.PrintedName) != "" {
		return card.PrintedName
	}
	names := make([]string, len(card.CardFaces))
	hasPrinted := false
	for index, face := range card.CardFaces {
		hasPrinted = hasPrinted || valueOf(face.PrintedName) != ""
		names[index] = firstOf(valueOf(face.PrintedName), face.Name)
	}
	if !hasPrinted {
		return nil
	}
	return new(strings.Join(names, " // "))
}
