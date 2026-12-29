package main

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
)

// healthcheck asks the program in the same container, because the image has no other program for it.
func healthcheck(ctx context.Context, cfg config.Config, _ []string) error {
	ctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	address := fmt.Sprintf("http://127.0.0.1:%d/api/", cfg.Port)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return err
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	// Without the key, the answer is that this device is not connected.
	if response.StatusCode >= http.StatusInternalServerError {
		return fmt.Errorf("the app answers with %s", response.Status)
	}
	return nil
}
