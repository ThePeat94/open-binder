package httpapi

import (
	"context"
	"net/http"
)

// Job is work in the background that a person can start and watch.
type Job[Status any] interface {
	Status(ctx context.Context) (Status, error)
	// Start does nothing while the job is running. Afterwards the status says that it runs.
	Start()
}

func showStatus[Status any](job Job[Status]) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		status, err := job.Status(r.Context())
		if err != nil {
			return err
		}
		return send(w, http.StatusOK, status)
	}
}

func startJob[Status any](job Job[Status]) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		job.Start()
		status, err := job.Status(r.Context())
		if err != nil {
			return err
		}
		return send(w, http.StatusAccepted, status)
	}
}
