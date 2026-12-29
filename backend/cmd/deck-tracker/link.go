package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/access"
	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
)

// link shows the address that connects a device with the app on a server.
func link(_ context.Context, cfg config.Config, args []string) error {
	domain := os.Getenv("DOMAIN")
	if len(args) > 0 {
		domain = args[0]
	}
	if domain == "" {
		return errors.New("usage: deck-tracker link <domain>")
	}
	key, err := access.ReadKey(cfg.AccessKeyFile())
	if err != nil {
		return err
	}
	// At home with Docker, the app has an address without a certificate, such as http://localhost:4600.
	if !strings.Contains(domain, "://") {
		domain = "https://" + domain
	}
	address := domain + "/?key=" + key
	code, err := qrCode(address)
	if err != nil {
		return err
	}
	fmt.Printf("%s\n%s\nWhoever has this link can see and change your collection.\n", code, address)
	return nil
}
