// Package download loads files from Scryfall and MTGJSON.
package download

import (
	"bufio"
	"compress/gzip"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/metrics"
)

// maxSilence is how long a service may send nothing until the connection counts as lost.
const maxSilence = 5 * time.Minute

// NewClient sends every request to upstreamURL when there is one, with the real host in front of the path. Tests use this
// to answer instead of Scryfall and MTGJSON: https://api.scryfall.com/sets becomes <upstreamURL>/api.scryfall.com/sets.
func NewClient(upstreamURL string) (*http.Client, error) {
	if upstreamURL == "" {
		return &http.Client{Transport: metrics.Upstream(http.DefaultTransport)}, nil
	}
	upstream, err := url.Parse(upstreamURL)
	if err != nil {
		return nil, fmt.Errorf("UPSTREAM_URL: %w", err)
	}
	return &http.Client{Transport: metrics.Upstream(redirect{upstream})}, nil
}

type redirect struct{ upstream *url.URL }

func (r redirect) RoundTrip(request *http.Request) (*http.Response, error) {
	copied := request.Clone(request.Context())
	copied.URL.Scheme, copied.URL.Host = r.upstream.Scheme, r.upstream.Host
	copied.URL.Path = "/" + request.URL.Host + request.URL.Path
	copied.URL.RawPath = "/" + request.URL.Host + request.URL.EscapedPath()
	copied.Host = r.upstream.Host
	return http.DefaultTransport.RoundTrip(copied)
}

// Service is a site that files come from. Error messages name it.
type Service struct {
	Name   string
	Client *http.Client
}

// Request answers only when the service had what was asked for. The caller closes the body.
func (s Service) Request(ctx context.Context, address string) (*http.Response, error) {
	return s.request(ctx, address, http.Header{})
}

func (s Service) request(ctx context.Context, address string, header http.Header) (*http.Response, error) {
	ctx, cancel := context.WithCancel(ctx)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		cancel()
		return nil, err
	}
	header.Set("User-Agent", "OpenBinder/0.1")
	header.Set("Accept", "application/json;q=0.9,*/*;q=0.8")
	request.Header = header
	silence := time.AfterFunc(maxSilence, cancel)
	response, err := s.Client.Do(request)
	silence.Stop()
	if err != nil {
		cancel()
		return nil, lostError{err}
	}
	response.Body = &body{source: response.Body, silence: silence, cancel: cancel}
	if response.StatusCode < 200 || response.StatusCode > 299 {
		response.Body.Close()
		return nil, apperr.BadRequest("serviceStatus", apperr.Params{"service": s.Name, "status": response.StatusCode})
	}
	return response, nil
}

// Open streams a file, unpacked when it is a gzip file. It tells onBytes how much has arrived, and how much there will be
// or -1. The caller closes the file.
func (s Service) Open(ctx context.Context, address string, onBytes func(received, size int64)) (io.ReadCloser, error) {
	// Asking for gzip keeps the client from unpacking the file itself, which would hide its size.
	response, err := s.request(ctx, address, http.Header{"Accept-Encoding": {"gzip"}})
	if err != nil {
		return nil, err
	}
	if response.StatusCode == http.StatusNoContent {
		response.Body.Close()
		return nil, apperr.BadRequest("emptyDownload", apperr.Params{"service": s.Name})
	}
	reader := bufio.NewReader(&counter{source: response.Body, size: response.ContentLength, onBytes: onBytes})
	for isGzip(reader) {
		unpacked, err := gzip.NewReader(reader)
		if err != nil {
			response.Body.Close()
			return nil, err
		}
		reader = bufio.NewReader(unpacked)
	}
	return file{Reader: reader, Closer: response.Body}, nil
}

func isGzip(reader *bufio.Reader) bool {
	head, _ := reader.Peek(2)
	return len(head) == 2 && head[0] == 0x1f && head[1] == 0x8b
}

type file struct {
	io.Reader
	io.Closer
}

// body ends the request when nothing arrives for too long, and marks errors of the connection.
type body struct {
	source  io.ReadCloser
	silence *time.Timer
	cancel  context.CancelFunc
}

func (b *body) Read(buffer []byte) (int, error) {
	b.silence.Reset(maxSilence)
	count, err := b.source.Read(buffer)
	b.silence.Stop()
	if err != nil && err != io.EOF {
		err = lostError{err}
	}
	return count, err
}

func (b *body) Close() error {
	b.silence.Stop()
	b.cancel()
	return b.source.Close()
}

type counter struct {
	source   io.Reader
	received int64
	size     int64
	onBytes  func(received, size int64)
}

func (c *counter) Read(buffer []byte) (int, error) {
	count, err := c.source.Read(buffer)
	c.received += int64(count)
	if c.onBytes != nil && count > 0 {
		c.onBytes(c.received, c.size)
	}
	return count, err
}

type lostError struct{ cause error }

func (e lostError) Error() string { return e.cause.Error() }

// Describe turns the reason why work with the service failed into a message for the person.
func (s Service) Describe(cause error) *apperr.Message {
	if known, ok := apperr.As(cause); ok {
		return &known.Message
	}
	message := apperr.NewMessage("jobFailed", apperr.Params{"details": cause.Error()})
	if _, isLost := errors.AsType[lostError](cause); isLost {
		message = apperr.NewMessage("serviceUnreachable", apperr.Params{"service": s.Name})
	}
	return &message
}
