package httpapi

import (
	"bytes"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const testKey = "ABCDEFGH2345"

func visit(handler http.Handler, path string, cookies ...*http.Cookie) *httptest.ResponseRecorder {
	request := httptest.NewRequest(http.MethodGet, "http://localhost"+path, nil)
	for _, cookie := range cookies {
		request.AddCookie(cookie)
	}
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func TestAccessKeyBlocksDevicesWithoutIt(t *testing.T) {
	handler := New(Dependencies{AccessKey: testKey, Authority: []byte("certificate")})
	for _, path := range []string{
		"/api/", "/api/cards", "/api/collections?key=" + testKey, "/api/connection", "/api/open-binder.crt", "/api/unknown",
		"/%61pi/cards",
	} {
		answer := visit(handler, path)
		if want := `{"error":{"id":"notConnected"}}`; answer.Code != http.StatusUnauthorized || answer.Body.String() != want {
			t.Errorf("got %d %s for %s", answer.Code, answer.Body, path)
		}
	}
	if visit(handler, "/api/cards", &http.Cookie{Name: accessCookie, Value: "WRONG"}).Code != http.StatusUnauthorized {
		t.Error("accepted a wrong cookie")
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

func TestConnectedPhonesGetTheCertificate(t *testing.T) {
	authority := []byte("certificate")
	handler := New(Dependencies{AccessKey: testKey, Authority: authority})
	const path = "/api/open-binder.crt"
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
