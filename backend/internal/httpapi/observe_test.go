package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

// names answers with whatever the test wants.
type names func(ctx context.Context) (*string, error)

func (n names) Find(ctx context.Context, _, _ string) (*string, error) { return n(ctx) }

func TestLogsOnlyRequestsThatNeedAttention(t *testing.T) {
	const address = "/api/cards/7a5c5e0a/names/de?key=" + testKey
	for name, test := range map[string]struct {
		find   names
		status int
		want   []string
	}{
		"success": {func(context.Context) (*string, error) { return new("Blitzschlag"), nil }, http.StatusOK, nil},
		"unexpected error": {
			func(context.Context) (*string, error) { return nil, errors.New("disk is full") },
			http.StatusInternalServerError, []string{"level=ERROR", "disk is full"},
		},
		"panic": {
			func(context.Context) (*string, error) { panic("no such card") },
			http.StatusInternalServerError, []string{"level=ERROR", "no such card", "observe_test.go"},
		},
		"slow": {
			func(context.Context) (*string, error) { time.Sleep(3 * time.Second); return nil, nil },
			http.StatusOK, []string{"level=WARN", `route="GET /api/cards/{id}/names/{language}"`, "status=200", "duration=3s"},
		},
	} {
		t.Run(name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				var lines strings.Builder
				got := visit(New(Dependencies{Log: slog.New(slog.NewTextHandler(&lines, nil)), LocalNames: test.find}), address)
				if got.Code != test.status {
					t.Errorf("got %d %s", got.Code, got.Body)
				}
				if test.status == http.StatusInternalServerError && !strings.Contains(got.Body.String(), `"id":"unexpected"`) {
					t.Errorf("got %s", got.Body)
				}
				log := lines.String()
				if test.want == nil && log != "" {
					t.Errorf("got the log %s", log)
				}
				for _, want := range test.want {
					if !strings.Contains(log, want) {
						t.Errorf("%q is missing in %s", want, log)
					}
				}
				if strings.Contains(log, testKey) {
					t.Errorf("the key is in %s", log)
				}
			})
		})
	}
}

func TestHalfAnAnswerDoesNotLookComplete(t *testing.T) {
	s := &server{Dependencies{Log: slog.New(slog.DiscardHandler)}}
	app := httptest.NewServer(s.observe(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"cards":[`))
		panic("no such card")
	})))
	defer app.Close()
	response, err := http.Get(app.URL)
	if err == nil {
		response.Body.Close()
		t.Errorf("got %d", response.StatusCode)
	}
}
