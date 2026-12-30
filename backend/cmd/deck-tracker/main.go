// Command deck-tracker answers the requests of the interface and loads cards and prices in the background.
package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/ThePeat94/open-binder/internal/access"
	"github.com/ThePeat94/open-binder/internal/cards"
	"github.com/ThePeat94/open-binder/internal/config"
	"github.com/ThePeat94/open-binder/internal/download"
	"github.com/ThePeat94/open-binder/internal/httpapi"
	"github.com/ThePeat94/open-binder/internal/metrics"
	"github.com/ThePeat94/open-binder/internal/prices"
	"github.com/ThePeat94/open-binder/internal/scan"
	"github.com/ThePeat94/open-binder/internal/store"
	"golang.org/x/sync/errgroup"
)

const (
	// shutdownTimeout is short, because browsers keep connections open for later.
	shutdownTimeout   = time.Second
	pictureRetryDelay = time.Second
)

// version is set by the build.
var version = "local"

var commands = map[string]func(ctx context.Context, cfg config.Config, args []string) error{
	"serve":       serve,
	"phone":       showPhoneGuide,
	"link":        link,
	"healthcheck": healthcheck,
}

func main() {
	name, args := "serve", os.Args[1:]
	if len(args) > 0 {
		name, args = args[0], args[1:]
	}
	command, ok := commands[name]
	if !ok {
		fmt.Fprintf(os.Stderr, "Unknown command %q\n", name)
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg, err := config.Load(os.Getenv)
	if err == nil {
		err = command(ctx, cfg, args)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func serve(ctx context.Context, cfg config.Config, args []string) error {
	flags := flag.NewFlagSet("serve", flag.ContinueOnError)
	isHosted := flags.Bool("hosted", false, "ask for the access key and listen on LISTEN_ADDRESS")
	withPhone := flags.Bool("phone", false, "also answer phones on PHONE_PORT, which need the key")
	if err := flags.Parse(args); err != nil {
		return err
	}
	log := slog.New(slog.NewTextHandler(os.Stdout, nil))
	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()

	client, err := download.NewClient(cfg.UpstreamURL)
	if err != nil {
		return err
	}
	host, accessKey := "127.0.0.1", ""
	if *isHosted {
		host = cfg.ListenAddress
		if accessKey, err = access.LoadKey(cfg.AccessKeyFile()); err != nil {
			return err
		}
	}

	// This ctx also ends when a server fails, so the jobs have to use it too.
	servers, ctx := errgroup.WithContext(ctx)
	importer := cards.NewImporter(ctx, log, db, client, func(ctx context.Context) error { return prices.Record(ctx, db) })
	artworks := scan.NewArtworks(ctx, log, db, client, pictureRetryDelay)
	dependencies := httpapi.Dependencies{
		Version: version, Log: log, DB: db, AccessKey: accessKey, IsHosted: *isHosted,
		Importer: importer, Backfill: prices.NewBackfill(ctx, log, db, client), Artworks: artworks,
		LocalNames: cards.NewLocalNames(db, client),
	}
	servers.Go(func() error {
		keepUpToDate(ctx, log, importer, artworks)
		return nil
	})
	servers.Go(func() error {
		return listen(ctx, log, "address", net.JoinHostPort(host, strconv.Itoa(cfg.Port)), httpapi.New(dependencies))
	})
	if cfg.MetricsAddress != "" {
		metrics.Pool(db)
		servers.Go(func() error { return listen(ctx, log, "metricsAddress", cfg.MetricsAddress, metrics.Handler()) })
	}
	if *withPhone {
		servers.Go(func() error { return servePhone(ctx, log, cfg, dependencies) })
	}
	return servers.Wait()
}

// listen writes its address into the log under the given name.
func listen(ctx context.Context, log *slog.Logger, name, address string, handler http.Handler) error {
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	log.Info("Open Binder is running", "version", version, name, "http://"+listener.Addr().String())
	server := &http.Server{
		Handler: handler, ReadHeaderTimeout: 10 * time.Second,
		ErrorLog: slog.NewLogLogger(log.Handler(), slog.LevelDebug),
	}
	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	timeout, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if server.Shutdown(timeout) != nil {
		return server.Close()
	}
	return nil
}
