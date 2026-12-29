// Command deck-tracker runs the app: the API, the interface and the jobs that load cards and prices.
package main

import (
	"context"
	"crypto/tls"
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

	"github.com/ThePeat94/mtg-deck-tracker/internal/access"
	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
	"github.com/ThePeat94/mtg-deck-tracker/internal/httpapi"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store"
	"golang.org/x/sync/errgroup"
)

// shutdownTimeout is short, because browsers keep connections open for later.
const shutdownTimeout = time.Second

// version is set by the build.
var version = "local"

var commands = map[string]func(ctx context.Context, cfg config.Config, args []string) error{
	"serve":       serve,
	"link":        link,
	"move":        move,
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
	withPhone := flags.Bool("phone", false, "open the app for phones on the same Wi-Fi")
	if err := flags.Parse(args); err != nil {
		return err
	}
	log := slog.New(slog.NewTextHandler(os.Stdout, nil))
	db, err := store.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()

	dependencies := httpapi.Dependencies{Log: log, DB: db, WebRoot: cfg.WebRoot, IsHosted: *isHosted}
	host := "127.0.0.1"
	if *isHosted {
		host = cfg.ListenAddress
		if dependencies.AccessKey, err = access.LoadKey(cfg.AccessKeyFile()); err != nil {
			return err
		}
	}
	servers, ctx := errgroup.WithContext(ctx)
	keepUpToDate, err := addJobs(ctx, cfg, &dependencies)
	if err != nil {
		return err
	}
	servers.Go(keepUpToDate)
	servers.Go(func() error {
		return listen(ctx, log, net.JoinHostPort(host, strconv.Itoa(cfg.Port)), httpapi.New(dependencies))
	})
	if *withPhone {
		servers.Go(func() error { return servePhone(ctx, log, cfg, dependencies) })
	}
	return servers.Wait()
}

func listen(ctx context.Context, log *slog.Logger, address string, handler http.Handler) error {
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	log.Info("Deck Tracker is running", "version", version, "address", "http://"+listener.Addr().String())
	return serveOn(ctx, log, listener, nil, handler)
}

// serveOn encrypts connections when there is a configuration for it.
func serveOn(
	ctx context.Context, log *slog.Logger, listener net.Listener, encrypted *tls.Config, handler http.Handler,
) error {
	server := &http.Server{
		Handler: handler, ReadHeaderTimeout: 10 * time.Second, TLSConfig: encrypted,
		ErrorLog: slog.NewLogLogger(log.Handler(), slog.LevelDebug),
	}
	failed := make(chan error, 1)
	go func() {
		if encrypted != nil {
			failed <- server.ServeTLS(listener, "", "")
		} else {
			failed <- server.Serve(listener)
		}
	}()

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
