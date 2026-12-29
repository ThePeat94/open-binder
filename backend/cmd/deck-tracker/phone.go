package main

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/config"
	"github.com/ThePeat94/mtg-deck-tracker/internal/httpapi"
	"github.com/ThePeat94/mtg-deck-tracker/internal/phone"
)

// phonePort is where the interface waits for phones, see vite.phone.config.ts.
const phonePort = 4643

// servePhone answers phones in the network at home. It only listens on this computer, because the interface passes the
// requests on.
func servePhone(ctx context.Context, log *slog.Logger, cfg config.Config, dependencies httpapi.Dependencies) error {
	setup, _, err := loadPhone(cfg)
	if err != nil {
		return err
	}
	dependencies.AccessKey, dependencies.Authority = setup.AccessKey, setup.Authority
	address := net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.PhonePort))
	return listen(ctx, log, "phoneAddress", address, httpapi.New(dependencies))
}

func loadPhone(cfg config.Config) (phone.Setup, []string, error) {
	addresses, err := phone.LocalAddresses()
	if err != nil {
		return phone.Setup{}, nil, err
	}
	setup, err := phone.Load(filepath.Join(cfg.DataDir, "phone"), addresses)
	return setup, addresses, err
}

// showPhoneGuide creates the certificate that the interface needs for phones, and shows how to connect one.
func showPhoneGuide(_ context.Context, cfg config.Config, _ []string) error {
	setup, addresses, err := loadPhone(cfg)
	if err != nil {
		return err
	}
	guide, err := phoneGuide(append(addresses, phone.LocalNames()...), setup.AccessKey)
	if err != nil {
		return err
	}
	fmt.Println(guide)
	return nil
}

func phoneGuide(names []string, key string) (string, error) {
	if len(names) == 0 {
		return "No network connection found. Connect the computer to the Wi-Fi and start again.", nil
	}
	links := make([]string, len(names))
	for index, name := range names {
		links[index] = fmt.Sprintf("https://%s:%d", name, phonePort)
	}
	code, err := qrCode(links[0] + "/?key=" + key)
	if err != nil {
		return "", err
	}
	guide := fmt.Sprintf("\nScan with your phone on the same Wi-Fi:\n\n%s\nOr open: %s\nKey: %s\n", code, links[0], key) +
		"Install as an app: on the phone under Cards, Filters, at the very bottom."
	if others := links[1:]; len(others) > 0 {
		guide += "\nIf that does not work, try: " + strings.Join(others, ", ")
	}
	return guide, nil
}
