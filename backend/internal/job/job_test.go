package job_test

import (
	"context"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
	"github.com/ThePeat94/mtg-deck-tracker/internal/job"
)

func TestRunner(t *testing.T) {
	runner := &job.Runner{Lifetime: t.Context()}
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
	work := func(context.Context) *apperr.Message {
		runs++
		<-proceed
		return new(apperr.NewMessage("jobFailed", nil))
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

	<-runner.Start(func(context.Context) *apperr.Message { return nil })
	expect(job.Idle, "")
}
