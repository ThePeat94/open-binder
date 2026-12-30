package scan

import (
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/job"
	"github.com/ThePeat94/open-binder/internal/store"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
	"github.com/jackc/pgx/v5/pgxpool"
)

func newArtworks(t *testing.T, db *pgxpool.Pool, pictures *fakePictures) *Artworks {
	return NewArtworks(t.Context(), slog.New(slog.DiscardHandler), db, &http.Client{Transport: pictures}, 0)
}

func runToEnd(artworks *Artworks) {
	<-artworks.runner.Start(artworks.run)
}

func statusOf(t *testing.T, artworks *Artworks) Status {
	t.Helper()
	status, err := artworks.Status(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	return status
}

func assertStatus(t *testing.T, artworks *Artworks, want Status) {
	t.Helper()
	if got := statusOf(t, artworks); got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func resume(t *testing.T, artworks *Artworks) {
	t.Helper()
	if err := artworks.Resume(t.Context()); err != nil {
		t.Fatal(err)
	}
}

func TestLoadsEveryPictureOnce(t *testing.T) {
	db := storetest.New(t)
	bolt := func(released string) func(*cards.ScryfallCard) {
		return func(card *cards.ScryfallCard) { card.Name, card.ReleasedAt = "Bolt", released }
	}
	cardtest.Insert(t, db,
		cardWithPicture(1, bolt("2010-01-01")),
		cardWithPicture(1, bolt("2020-01-01")),
		cardWithPicture(1, func(card *cards.ScryfallCard) { card.Name, card.Frame = "Bolt", "1997" }),
		cardWithPicture(2, nil),
		cardWithPicture(3, func(card *cards.ScryfallCard) { card.ImageStatus = "placeholder" }),
	)
	pictures := &fakePictures{}
	artworks := newArtworks(t, db, pictures)
	assertStatus(t, artworks, Status{State: job.Idle, Artworks: 3})
	for range 2 {
		runToEnd(artworks)
		assertStatus(t, artworks, Status{State: job.Idle, Percent: 100, Artworks: 3, Hashed: 3})
		if len(pictures.asked) != 3 {
			t.Errorf("asked for %v", pictures.asked)
		}
	}
}

func TestTriesABrokenPictureAgainInTheNextRun(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardWithPicture(1, nil), cardWithPicture(2, nil), cardWithPicture(3, nil))
	artworks := newArtworks(t, db, &fakePictures{broken: map[string][]int{thumb(2): {http.StatusNotFound}}})
	runToEnd(artworks)
	assertStatus(t, artworks, Status{State: job.Idle, Percent: 66, Artworks: 3, Hashed: 2, Skipped: 1})
	runToEnd(artworks)
	assertStatus(t, artworks, Status{State: job.Idle, Percent: 100, Artworks: 3, Hashed: 3})
}

func TestAsksAgainWhenScryfallIsBusy(t *testing.T) {
	for _, test := range []struct {
		answers []int
		hashed  int
		asked   int
	}{
		{[]int{http.StatusTooManyRequests, http.StatusBadGateway}, 1, 3},
		{[]int{http.StatusBadGateway, http.StatusBadGateway, http.StatusBadGateway}, 0, 3},
		{[]int{http.StatusFound}, 0, 1},
	} {
		t.Run(fmt.Sprint(test.answers), func(t *testing.T) {
			db := storetest.New(t)
			cardtest.Insert(t, db, cardWithPicture(1, nil))
			pictures := &fakePictures{broken: map[string][]int{thumb(1): test.answers}}
			artworks := newArtworks(t, db, pictures)
			runToEnd(artworks)
			if got := statusOf(t, artworks).Hashed; got != test.hashed || len(pictures.asked) != test.asked {
				t.Errorf("hashed %d after %d requests, want %d after %d", got, len(pictures.asked), test.hashed, test.asked)
			}
		})
	}
}

func TestStopsWhenNothingCanBeLoaded(t *testing.T) {
	db := storetest.New(t)
	pictures := &fakePictures{broken: map[string][]int{}}
	var added []cards.ScryfallCard
	for seed := range 200 {
		added = append(added, cardWithPicture(seed, nil))
		pictures.broken[thumb(seed)] = []int{http.StatusNotFound}
	}
	cardtest.Insert(t, db, added...)
	artworks := newArtworks(t, db, pictures)
	runToEnd(artworks)
	status := statusOf(t, artworks)
	if status.State != job.Failed || status.Hashed != 0 || status.Error == nil || status.Error.ID != "picturesUnreachable" {
		t.Errorf("got %+v", status)
	}
	if len(pictures.asked) >= 40 {
		t.Errorf("asked %d times", len(pictures.asked))
	}
}

func TestResumeOnlyAfterThePersonHasStarted(t *testing.T) {
	db := storetest.New(t)
	cardtest.Insert(t, db, cardWithPicture(1, nil))
	pictures := &fakePictures{broken: map[string][]int{thumb(3): {http.StatusNotFound}}}
	resume(t, newArtworks(t, db, pictures))
	if len(pictures.asked) != 0 {
		t.Fatalf("asked for %v before the start", pictures.asked)
	}
	runToEnd(newArtworks(t, db, pictures))

	cardtest.Insert(t, db, cardWithPicture(2, nil), cardWithPicture(3, nil))
	restarted := newArtworks(t, db, pictures)
	for range 2 {
		resume(t, restarted)
		assertStatus(t, restarted, Status{State: job.Idle, Percent: 66, Artworks: 3, Hashed: 2, Skipped: 1})
		if len(pictures.asked) != 3 {
			t.Errorf("asked for %v", pictures.asked)
		}
	}
}

func TestBeginsWithTheNewestCards(t *testing.T) {
	db := storetest.New(t)
	for _, year := range []int{2003, 2024, 1994} {
		cardtest.Insert(t, db, cardWithPicture(year, func(card *cards.ScryfallCard) {
			card.ReleasedAt = fmt.Sprintf("%d-01-01", year)
		}))
	}
	pending, err := newArtworks(t, db, &fakePictures{}).prepare(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	var addresses []string
	for _, artwork := range pending {
		addresses = append(addresses, artwork.URL)
	}
	if want := []string{thumb(2024), thumb(2003), thumb(1994)}; !slices.Equal(addresses, want) {
		t.Errorf("got %v, want %v", addresses, want)
	}
}

func TestNeverLoadsFromElsewhere(t *testing.T) {
	for _, address := range []string{
		"http://cards.scryfall.io/thumb/1.webp",
		"https://cards.scryfall.io.example.com/thumb/1.webp",
		"https://localhost/thumb/1.webp",
	} {
		t.Run(address, func(t *testing.T) {
			db := storetest.New(t)
			cardtest.Insert(t, db, cardWithPicture(1, func(card *cards.ScryfallCard) {
				card.ImageURIs = cards.ImageURIs{"thumb": address}
			}))
			pictures := &fakePictures{}
			artworks := newArtworks(t, db, pictures)
			runToEnd(artworks)
			assertStatus(t, artworks, Status{State: job.Idle, Artworks: 1, Skipped: 1})
			if len(pictures.asked) != 0 {
				t.Errorf("asked for %v", pictures.asked)
			}
		})
	}
}

func TestNeedsCardData(t *testing.T) {
	db := storetest.New(t)
	artworks := newArtworks(t, db, &fakePictures{})
	assertStatus(t, artworks, Status{State: job.Idle, NeedsCardData: true})
	cardtest.Insert(t, db, cardWithPicture(1, nil))
	assertStatus(t, artworks, Status{State: job.Idle, Artworks: 1})
	if err := store.SetMeta(t.Context(), db, "cards_incomplete", "true"); err != nil {
		t.Fatal(err)
	}
	assertStatus(t, artworks, Status{State: job.Idle, Artworks: 1, NeedsCardData: true})
	resume(t, artworks)
	runToEnd(artworks)
	if status := statusOf(t, artworks); status.Hashed != 0 || status.Error == nil || status.Error.ID != "updateCardsFirst" {
		t.Errorf("got %+v", status)
	}
}
