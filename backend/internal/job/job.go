// Package job runs long work in the background, such as loading all cards.
package job

import (
	"context"
	"sync"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

type State string

const (
	Idle    State = "idle"
	Running State = "running"
	Failed  State = "failed"
)

// Runner does one piece of work at a time.
type Runner struct {
	// Lifetime ends running work when the program stops.
	Lifetime context.Context

	mu     sync.Mutex
	ended  chan struct{}
	failed *apperr.Message
}

// Start begins the work unless some is running already. The answer closes when the running work has ended. A message from
// the work is what the person gets to read, so silent work has to answer nil.
func (r *Runner) Start(work func(ctx context.Context) *apperr.Message) <-chan struct{} {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.ended != nil {
		return r.ended
	}
	ended := make(chan struct{})
	r.ended, r.failed = ended, nil
	go func() {
		failed := work(r.Lifetime)
		r.mu.Lock()
		r.ended, r.failed = nil, failed
		r.mu.Unlock()
		close(ended)
	}()
	return ended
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
