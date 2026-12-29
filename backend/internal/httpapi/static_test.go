package httpapi

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// webRoot is a folder like the one with the built interface.
func webRoot(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	for name, content := range map[string]string{
		"index.html":           "<title>Deck Tracker</title>",
		"manifest.webmanifest": "{}",
		"assets/index-abc.js":  "start()",
		"ocr/worker.min.js":    "work()",
		"ocr/eng.data.gz":      "letters",
	} {
		file := filepath.Join(root, name)
		if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func TestStaticFiles(t *testing.T) {
	handler := New(Dependencies{WebRoot: webRoot(t)})
	const (
		page       = "<title>Deck Tracker</title>"
		html       = "text/html; charset=utf-8"
		script     = "application/javascript; charset=utf-8"
		checkAgain = "public, max-age=0"
		keep       = "public, max-age=31536000, immutable"
		keepAWeek  = "public, max-age=604800"
	)
	for _, test := range []struct{ path, body, contentType, caching string }{
		{"/", page, html, checkAgain},
		{"/index.html", page, html, checkAgain},
		{"/decks", page, html, checkAgain},
		{"/assets/gone.js", page, html, checkAgain},
		{"/assets/", page, html, checkAgain},
		{"/assets/index-abc.js", "start()", script, keep},
		{"/manifest.webmanifest", "{}", "application/manifest+json", checkAgain},
		{"/api/scan/ocr/worker.min.js", "work()", script, keepAWeek},
		{"/api/scan/ocr/eng.data.gz", "letters", "application/gzip", keepAWeek},
	} {
		answer := visit(handler, test.path)
		if answer.Code != http.StatusOK || answer.Body.String() != test.body {
			t.Errorf("got %d %q for %s", answer.Code, answer.Body, test.path)
		}
		if got := answer.Header().Get("Content-Type"); got != test.contentType {
			t.Errorf("got the type %q for %s, want %q", got, test.path, test.contentType)
		}
		if got := answer.Header().Get("Cache-Control"); got != test.caching {
			t.Errorf("got the caching %q for %s, want %q", got, test.path, test.caching)
		}
	}
	for _, path := range []string{
		"/api/scan/ocr/", "/api/scan/ocr/nope.js", "/api/scan/ocr/..%2Findex.html", "/api/scan/ocr/%2e%2e", "/api/unknown",
	} {
		answer := visit(handler, path)
		if answer.Code != http.StatusNotFound || answer.Body.String() != `{"error":{"id":"notFound"}}` {
			t.Errorf("got %d %s for %s", answer.Code, answer.Body, path)
		}
	}
}

func TestBrowsersKeepAFileUntilItChanges(t *testing.T) {
	root := webRoot(t)
	handler := New(Dependencies{WebRoot: root})
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("If-None-Match", visit(handler, "/").Header().Get("ETag"))
	statusNow := func() int {
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		return recorder.Code
	}
	if got := statusNow(); got != http.StatusNotModified {
		t.Errorf("got %d for the same file", got)
	}
	if err := os.WriteFile(filepath.Join(root, "index.html"), []byte("<title>New</title>"), 0o600); err != nil {
		t.Fatal(err)
	}
	if got := statusNow(); got != http.StatusOK {
		t.Errorf("got %d for a new file", got)
	}
}

func TestOtherWebsitesCannotChangeAnything(t *testing.T) {
	handler := New(Dependencies{})
	for site, want := range map[string]int{
		"cross-site": http.StatusForbidden, "same-site": http.StatusForbidden, "same-origin": http.StatusNotFound,
	} {
		request := httptest.NewRequest(http.MethodPost, "/api/unknown", nil)
		request.Header.Set("Sec-Fetch-Site", site)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != want {
			t.Errorf("got %d for %s, want %d", recorder.Code, site, want)
		}
	}
}
