package scan

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
)

const (
	parallelDownloads = 8
	attempts          = 3
	downloadTimeout   = 15 * time.Second
	maxFile           = 5 << 20
)

type pendingArtwork struct {
	Artwork
	URL string `db:"image_thumb"`
}

type hashedArtwork struct {
	Artwork
	hash Hash
	err  error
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
