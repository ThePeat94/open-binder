package httpapi

import (
	"net/http"
	"net/http/httptest"
	"slices"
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

func TestTellsItsVersionWithoutTheKey(t *testing.T) {
	answer := visit(New(Dependencies{Version: "5b60091", AccessKey: testKey}), "/api/version")
	if want := `{"version":"5b60091"}`; answer.Code != http.StatusOK || answer.Body.String() != want {
		t.Errorf("got %d %s", answer.Code, answer.Body)
	}
}

func TestNoAnswerStaysInACache(t *testing.T) {
	atHome := New(Dependencies{Authority: []byte("certificate")})
	for name, answer := range map[string]*httptest.ResponseRecorder{
		"unknown": visit(atHome, "/api/unknown"), "certificate": visit(atHome, "/api/open-binder.crt"),
		"without key": visit(New(Dependencies{AccessKey: testKey}), "/api/cards"),
		"wrong key":   offerKey(New(Dependencies{AccessKey: testKey}), `{"key":"WRONG"}`),
	} {
		if got := answer.Header().Values("Cache-Control"); !slices.Equal(got, []string{"no-store"}) {
			t.Errorf("got %q for %s", got, name)
		}
	}
}

func TestOtherWebsitesCannotChangeAnything(t *testing.T) {
	handler := New(Dependencies{})
	for site, want := range map[string]int{
		"cross-site": http.StatusForbidden, "same-site": http.StatusForbidden, "same-origin": http.StatusNotFound,
	} {
		request := httptest.NewRequest(http.MethodPost, "http://localhost/api/unknown", nil)
		request.Header.Set("Sec-Fetch-Site", site)
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, request)
		if recorder.Code != want {
			t.Errorf("got %d for %s, want %d", recorder.Code, site, want)
		}
	}
}

func TestAnswersOtherNamesOnlyWithAKey(t *testing.T) {
	for host, want := range map[string]int{
		"localhost:4600": http.StatusNotFound, "127.0.0.1:4602": http.StatusNotFound, "[::1]:4602": http.StatusNotFound,
		"localhost": http.StatusNotFound, "[::1]": http.StatusNotFound,
		"cards.example.com:4602": http.StatusForbidden, "localhost.example.com": http.StatusForbidden,
		"192.168.0.10:4602": http.StatusForbidden, "": http.StatusForbidden,
	} {
		request := httptest.NewRequest(http.MethodGet, "/api/unknown", nil)
		request.Host = host
		request.AddCookie(&http.Cookie{Name: accessCookie, Value: testKey})
		atHome, withKey := httptest.NewRecorder(), httptest.NewRecorder()
		New(Dependencies{}).ServeHTTP(atHome, request)
		New(Dependencies{AccessKey: testKey}).ServeHTTP(withKey, request)
		if atHome.Code != want || withKey.Code != http.StatusNotFound {
			t.Errorf("got %d at home and %d with a key for %q", atHome.Code, withKey.Code, host)
		}
	}
}
