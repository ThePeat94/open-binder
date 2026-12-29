package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestOnlyAnswersRequestsForData(t *testing.T) {
	for _, handler := range []http.Handler{New(Dependencies{}), New(Dependencies{AccessKey: testKey})} {
		for _, path := range []string{"/", "/index.html", "/decks", "/manifest.webmanifest", "/assets/", "/?key=" + testKey} {
			if got := visit(handler, path).Code; got != http.StatusNotFound {
				t.Errorf("got %d for %s", got, path)
			}
		}
	}
	unknown := visit(New(Dependencies{}), "/api/unknown")
	if want := `{"error":{"id":"notFound"}}`; unknown.Code != http.StatusNotFound || unknown.Body.String() != want {
		t.Errorf("got %d %s", unknown.Code, unknown.Body)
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
