package download_test

import (
	"bytes"
	"compress/gzip"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/download"
)

const content = "one line\nanother line\n"

func newService(t *testing.T, answer http.HandlerFunc) download.Service {
	t.Helper()
	upstream := httptest.NewServer(answer)
	t.Cleanup(upstream.Close)
	client, err := download.NewClient(upstream.URL)
	if err != nil {
		t.Fatal(err)
	}
	return download.Service{Name: "Scryfall", Client: client}
}

func pack(t *testing.T, content string) []byte {
	t.Helper()
	var packed bytes.Buffer
	writer := gzip.NewWriter(&packed)
	_, _ = writer.Write([]byte(content))
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return packed.Bytes()
}

func TestOpen(t *testing.T) {
	packed := pack(t, content)
	for _, test := range []struct {
		name     string
		encoding string
		body     []byte
		want     string
	}{
		{"a gzip file", "", packed, content},
		{"a gzip file that is sent as an encoded one", "gzip", packed, content},
		{"an unpacked file", "", []byte(content), content},
		{"an empty file", "", nil, ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			service := newService(t, func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/data.scryfall.io/cards" {
					t.Errorf("asked for %s", r.URL.Path)
				}
				w.Header().Set("Content-Type", "application/octet-stream")
				w.Header().Set("Content-Length", strconv.Itoa(len(test.body)))
				if test.encoding != "" {
					w.Header().Set("Content-Encoding", test.encoding)
				}
				_, _ = w.Write(test.body)
			})
			var received, size int64
			file, err := service.Open(t.Context(), "https://data.scryfall.io/cards", func(now, all int64) {
				received, size = now, all
			})
			if err != nil {
				t.Fatal(err)
			}
			defer file.Close()
			read, err := io.ReadAll(file)
			if err != nil || string(read) != test.want {
				t.Errorf("got %q, %v", read, err)
			}
			if want := int64(len(test.body)); received != want || size != want {
				t.Errorf("reported %d of %d, want %d", received, size, want)
			}
		})
	}
}

func TestDescribe(t *testing.T) {
	packed := pack(t, content)
	for _, test := range []struct {
		name   string
		answer http.HandlerFunc
		id     string
	}{
		{"an error status", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(503) }, "serviceStatus"},
		{"no content", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(204) }, "emptyDownload"},
		{"no answer", func(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) }, "serviceUnreachable"},
		{"a lost connection", func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Length", strconv.Itoa(len(packed)))
			_, _ = w.Write(packed[:len(packed)/2])
		}, "serviceUnreachable"},
		{"a file that was cut off", func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write(packed[:len(packed)/2])
		}, "jobFailed"},
	} {
		t.Run(test.name, func(t *testing.T) {
			service := newService(t, test.answer)
			file, err := service.Open(t.Context(), "https://data.scryfall.io/cards", nil)
			if err == nil {
				_, err = io.ReadAll(file)
				_ = file.Close()
			}
			if err == nil {
				t.Fatal("got no error")
			}
			if message := service.Describe(err); message.ID != test.id {
				t.Errorf("got %v, want %s", message, test.id)
			}
		})
	}
	known := apperr.BadRequest("noDownloadLink", nil)
	if message := (download.Service{}).Describe(errors.Join(known)); message.ID != "noDownloadLink" {
		t.Errorf("got %v", message)
	}
}

func TestRequestKeepsEscapedPaths(t *testing.T) {
	service := newService(t, func(_ http.ResponseWriter, r *http.Request) {
		if want := "/api.scryfall.com/cards/tst/1%2F2/de?q=a%20b"; r.RequestURI != want {
			t.Errorf("got %s, want %s", r.RequestURI, want)
		}
	})
	response, err := service.Request(t.Context(), "https://api.scryfall.com/cards/tst/1%2F2/de?q=a%20b")
	if err != nil {
		t.Fatal(err)
	}
	_ = response.Body.Close()
}
