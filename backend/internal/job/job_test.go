package job_test

import (
	"context"
	"errors"
	"log/slog"
	"regexp"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/job"
)

func newRunner(lifetime context.Context, lines *strings.Builder) *job.Runner {
	return &job.Runner{
		Name: "cards", Log: slog.New(slog.NewTextHandler(lines, nil)), Lifetime: lifetime,
		Describe: func(error) *apperr.Message { return new(apperr.NewMessage("jobFailed", nil)) },
	}
}

func TestRunner(t *testing.T) {
	runner := newRunner(t.Context(), &strings.Builder{})
	expect := func(want job.State, wantID string) {
		t.Helper()
		state, failed := runner.State()
		id := ""
		if failed != nil {
			id = failed.ID
		}
		if state != want || id != wantID {
			t.Errorf("got %s %q, want %s %q", state, id, want, wantID)
		}
	}
	expect(job.Idle, "")

	proceed, runs := make(chan struct{}), 0
	work := func(context.Context) (int, error) {
		runs++
		<-proceed
		return 0, errors.New("no answer")
	}
	first, second := runner.Start(work), runner.Start(work)
	expect(job.Running, "")
	close(proceed)
	<-first
	<-second
	expect(job.Failed, "jobFailed")
	if runs != 1 {
		t.Errorf("the work ran %d times at once", runs)
	}

	<-runner.Start(func(context.Context) (int, error) { return 0, nil })
	expect(job.Idle, "")
}

func TestLogsOnlyNewsAndFailures(t *testing.T) {
	stopped, stop := context.WithCancel(t.Context())
	stop()
	for name, test := range map[string]struct {
		lifetime context.Context
		count    int
		err      error
		want     string
	}{
		"news":        {t.Context(), 312, nil, `level=INFO msg="job finished" job=cards count=312 duration=\S+\n$`},
		"nothing new": {t.Context(), 0, nil, `^$`},
		"failure":     {t.Context(), 0, errors.New("no answer"), `level=WARN msg="job failed" job=cards duration=\S+ error="no answer"\n$`},
		"shutdown":    {stopped, 0, context.Canceled, `^$`},
	} {
		t.Run(name, func(t *testing.T) {
			var lines strings.Builder
			<-newRunner(test.lifetime, &lines).Start(func(context.Context) (int, error) { return test.count, test.err })
			if !regexp.MustCompile(test.want).MatchString(lines.String()) {
				t.Errorf("got %q, want %s", lines.String(), test.want)
			}
		})
	}
}
