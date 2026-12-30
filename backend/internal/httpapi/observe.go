package httpapi

import (
	"net/http"
	"runtime/debug"
	"time"

	"github.com/ThePeat94/open-binder/internal/apperr"
	"github.com/ThePeat94/open-binder/internal/metrics"
)

const (
	slowRequest = 2 * time.Second
	// clientGone is the status that nginx uses when nobody has waited for the answer.
	clientGone = 499
)

// observe counts every request. The log only gets those that broke the program or took very long. It never gets a
// query, because older links have the key in there.
func (s *server) observe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		answer := &answer{ResponseWriter: w}
		begin := time.Now()
		defer func() {
			cause, isHalfSent := recover(), answer.status != 0
			if cause != nil {
				s.Log.Error("request panicked", "route", r.Pattern, "cause", cause, "stack", string(debug.Stack()))
				if !isHalfSent {
					_ = send(answer, http.StatusInternalServerError, map[string]any{"error": s.unexpected()})
				}
			}
			status := answer.status
			switch {
			case status == 0 && r.Context().Err() != nil:
				status = clientGone
			case status == 0:
				status = http.StatusOK
			}
			took := time.Since(begin)
			metrics.Request(r.Pattern, status, took)
			if took >= slowRequest {
				s.Log.Warn("request was slow", "route", r.Pattern, "status", status, "duration", took.Round(time.Millisecond))
			}
			if cause != nil && isHalfSent {
				// Closes the connection. Otherwise, half an answer looks complete.
				panic(http.ErrAbortHandler)
			}
		}()
		next.ServeHTTP(answer, r)
	})
}

func (s *server) unexpected() apperr.Message {
	return apperr.NewMessage("unexpected", apperr.Params{"isHosted": s.IsHosted})
}

// answer remembers its status.
type answer struct {
	http.ResponseWriter
	status int
}

func (a *answer) WriteHeader(status int) {
	if a.status == 0 {
		a.status = status
	}
	a.ResponseWriter.WriteHeader(status)
}

func (a *answer) Write(body []byte) (int, error) {
	if a.status == 0 {
		a.status = http.StatusOK
	}
	return a.ResponseWriter.Write(body)
}
