package httpapi

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

const testKey = "ABCDEFGH2345"

func visit(handler http.Handler, path string, cookies ...*http.Cookie) *httptest.ResponseRecorder {
	request := httptest.NewRequest(http.MethodGet, path, nil)
	for _, cookie := range cookies {
		request.AddCookie(cookie)
	}
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func TestAccessKeyBlocksDevicesWithoutIt(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	api := visit(handler, "/api/cards")
	if want := `{"error":{"id":"notConnected"}}`; api.Code != http.StatusUnauthorized || api.Body.String() != want {
		t.Errorf("got %d %s", api.Code, api.Body)
	}
	page := visit(handler, "/cards")
	if page.Code != http.StatusUnauthorized || !strings.Contains(page.Body.String(), "Connect this device") {
		t.Errorf("got %d %s", page.Code, page.Body)
	}
	if visit(handler, "/api/cards", &http.Cookie{Name: accessCookie, Value: "WRONG"}).Code != http.StatusUnauthorized {
		t.Error("accepted a wrong cookie")
	}
}

func TestAccessKeyConnectsADeviceOnce(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	for _, typed := range []string{testKey, "abcd-efgh%202345"} {
		answer := visit(handler, "/?key="+typed)
		if answer.Code != http.StatusFound || answer.Header().Get("Location") != "/" {
			t.Fatalf("got %d to %q for %s", answer.Code, answer.Header().Get("Location"), typed)
		}
		want := "deck_tracker_key=ABCDEFGH2345; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax"
		if got := answer.Header().Get("Set-Cookie"); got != want {
			t.Errorf("got the cookie %q, want %q", got, want)
		}
		if got := visit(handler, "/api/unknown", answer.Result().Cookies()...).Code; got != http.StatusNotFound {
			t.Errorf("got %d with the cookie", got)
		}
	}
}

func TestConnectPageTellsWhereToFindTheKey(t *testing.T) {
	for _, test := range []struct {
		isHosted bool
		path     string
		want     string
	}{
		{false, "/", "Scan the QR code in the terminal on your computer, or enter the key below it."},
		{false, "/?key=WRONG", "This key is not correct. Check it in the terminal on your computer."},
		{true, "/", "Enter the key that you were given."},
		{true, "/?key=WRONG", "This key is not correct."},
		{true, "/?key=", "This key is not correct."},
	} {
		page := visit(New(Dependencies{AccessKey: testKey, IsHosted: test.isHosted}), test.path).Body.String()
		if hint := regexp.MustCompile(`<p>(.*)</p>`).FindStringSubmatch(page); hint == nil || hint[1] != test.want {
			t.Errorf("got %q for %s, want %q", hint, test.path, test.want)
		}
	}
}

func TestAccessKeyCannotBeGuessed(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	for attempt := range maxFailures {
		visit(handler, fmt.Sprintf("/?key=WRONG%d", attempt))
	}
	if got := visit(handler, "/?key="+testKey).Code; got != http.StatusUnauthorized {
		t.Errorf("got %d after too many wrong keys", got)
	}
	if got := visit(handler, "/api/unknown", &http.Cookie{Name: accessCookie, Value: testKey}).Code; got != http.StatusNotFound {
		t.Errorf("got %d on a connected device", got)
	}
}

func offerKey(handler http.Handler, body string) *httptest.ResponseRecorder {
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/api/connection", strings.NewReader(body)))
	return recorder
}

func TestConnectsADeviceThatKnowsTheKey(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	for _, typed := range []string{testKey, " abcd-efgh 2345 "} {
		answer := offerKey(handler, `{"key":"`+typed+`"}`)
		if answer.Code != http.StatusNoContent {
			t.Fatalf("got %d %s for %q", answer.Code, answer.Body, typed)
		}
		want := "deck_tracker_key=" + testKey + "; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax"
		if got := answer.Header().Get("Set-Cookie"); got != want {
			t.Errorf("got the cookie %q, want %q", got, want)
		}
		if got := visit(handler, "/api/unknown", answer.Result().Cookies()...).Code; got != http.StatusNotFound {
			t.Errorf("got %d with the cookie", got)
		}
	}
}

func TestDoesNotConnectADeviceWithoutTheKey(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	for body, want := range map[string]string{
		`{"key":"WRONG"}`: `403 {"error":{"id":"wrongKey"}}`,
		`{"key":" - "}`:   `400 {"error":{"id":"invalidInput"}}`,
		`{}`:              `400 {"error":{"id":"invalidInput"}}`,
	} {
		answer := offerKey(handler, body)
		if got := fmt.Sprint(answer.Code, " ", answer.Body); got != want || answer.Header().Get("Set-Cookie") != "" {
			t.Errorf("got %s for %s, want %s", got, body, want)
		}
	}
}

func TestStopsLookingAtKeysAfterTooManyWrongOnes(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey})
	for range maxFailures {
		offerKey(handler, `{"key":"WRONG"}`)
	}
	answer := offerKey(handler, `{"key":"`+testKey+`"}`)
	if want := `{"error":{"id":"tooManyKeys"}}`; answer.Code != http.StatusTooManyRequests || answer.Body.String() != want {
		t.Errorf("got %d %s", answer.Code, answer.Body)
	}
	if got := visit(handler, "/api/unknown", &http.Cookie{Name: accessCookie, Value: testKey}).Code; got != http.StatusNotFound {
		t.Errorf("got %d on a connected device", got)
	}
}

func TestSomeFilesArePublic(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey, WebRoot: webRoot(t)})
	for path, want := range map[string]int{
		"/manifest.webmanifest":   http.StatusOK,
		"/manifest.webmanifest/x": http.StatusUnauthorized,
		"/assets/index-abc.js":    http.StatusUnauthorized,
		"/ocr/worker.js":          http.StatusUnauthorized,
		"/x/../icon.svg":          http.StatusUnauthorized,
	} {
		if got := visit(handler, path).Code; got != want {
			t.Errorf("got %d for %s, want %d", got, path, want)
		}
	}
}

func TestConnectedPhonesGetTheCertificate(t *testing.T) {
	authority := []byte("certificate")
	handler := New(Dependencies{AccessKey: testKey, Authority: authority})
	const path = "/api/deck-tracker.crt"
	if got := visit(handler, path).Code; got != http.StatusUnauthorized {
		t.Errorf("got %d without the key", got)
	}
	file := visit(handler, path, &http.Cookie{Name: accessCookie, Value: testKey})
	if file.Code != http.StatusOK || !bytes.Equal(file.Body.Bytes(), authority) {
		t.Errorf("got %d %s", file.Code, file.Body)
	}
	if got := file.Header().Get("Content-Type"); got != "application/x-x509-ca-cert" {
		t.Errorf("got the type %q", got)
	}
}
