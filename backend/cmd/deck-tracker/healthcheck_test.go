package main

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
)

func TestHealthcheckFailsWhenTheAppDoes(t *testing.T) {
	status := http.StatusOK
	app := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(status) }))
	defer app.Close()
	cfg := config.Config{Port: app.Listener.Addr().(*net.TCPAddr).Port}

	if err := healthcheck(t.Context(), cfg, nil); err != nil {
		t.Error(err)
	}
	status = http.StatusInternalServerError
	if healthcheck(t.Context(), cfg, nil) == nil {
		t.Error("no error although the app answers with one")
	}
	app.Close()
	if healthcheck(t.Context(), cfg, nil) == nil {
		t.Error("no error although nothing answers")
	}
}
