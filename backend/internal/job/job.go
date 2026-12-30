// Package job runs long work in the background, such as loading all cards.
package job

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/metrics"
)

type State string

const (
	Idle    State = "idle"
	Running State = "running"
	Failed  State = "failed"
)

// Runner does one piece of work at a time.
type Runner struct {
	// Name is what the log calls the work.
	Name string
	Log  *slog.Logger
	// Describe turns an error into what the person gets to read. For silent work, it has to answer nil.
	Describe func(err error) *apperr.Message
	// Lifetime ends running work when the program stops.
	Lifetime context.Context

	mu     sync.Mutex
	ended  chan struct{}
	failed *apperr.Message
}

// Work answers how much was new, for example how many cards.
type Work func(ctx context.Context) (count int, err error)

// Start begins the work unless some is running already. The answer closes when the running work has ended.
func (r *Runner) Start(work Work) <-chan struct{} {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.ended != nil {
		return r.ended
	}
	ended := make(chan struct{})
	r.ended, r.failed = ended, nil
	go func() {
		begin := time.Now()
		count, err := work(r.Lifetime)
		var failed *apperr.Message
		// When the program stops, the work has not failed.
		if r.Lifetime.Err() == nil {
			r.report(count, err, time.Since(begin))
			if err != nil {
				failed = r.Describe(err)
			}
		}
		r.mu.Lock()
		r.ended, r.failed = nil, failed
		r.mu.Unlock()
		close(ended)
	}()
	return ended
}

// report keeps quiet when nothing was new, because the app looks for news every hour.
func (r *Runner) report(count int, err error, took time.Duration) {
	metrics.Job(r.Name, err, took)
	took = took.Round(time.Millisecond)
	switch {
	case err != nil:
		r.Log.Warn("job failed", "job", r.Name, "duration", took, "error", err)
	case count > 0:
		r.Log.Info("job finished", "job", r.Name, "count", count, "duration", took)
	}
}

// State answers why the latest work failed when it did.
func (r *Runner) State() (State, *apperr.Message) {
	r.mu.Lock()
	defer r.mu.Unlock()
	switch {
	case r.ended != nil:
		return Running, nil
	case r.failed != nil:
		return Failed, r.failed
	default:
		return Idle, nil
	}
}
