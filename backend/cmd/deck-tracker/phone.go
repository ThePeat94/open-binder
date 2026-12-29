package main

import (
	"context"
	"crypto/tls"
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

// servePhone opens the app for phones in the network at home, which need the key and have to trust the certificate.
func servePhone(ctx context.Context, log *slog.Logger, cfg config.Config, dependencies httpapi.Dependencies) error {
	addresses, err := phone.LocalAddresses()
	if err != nil {
		return err
	}
	setup, err := phone.Load(filepath.Join(cfg.DataDir, "phone"), addresses)
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp", net.JoinHostPort("0.0.0.0", strconv.Itoa(cfg.PhonePort)))
	if err != nil {
		return err
	}
	port := listener.Addr().(*net.TCPAddr).Port
	guide, err := phoneGuide(append(addresses, phone.LocalNames()...), port, setup.AccessKey)
	if err != nil {
		listener.Close()
		return err
	}
	fmt.Println(guide)
	log.Info("Phones can connect", "phoneAddress", fmt.Sprintf("https://127.0.0.1:%d", port))
	dependencies.AccessKey, dependencies.Authority = setup.AccessKey, setup.Authority
	encrypted := &tls.Config{Certificates: []tls.Certificate{setup.Certificate}}
	return serveOn(ctx, log, listener, encrypted, httpapi.New(dependencies))
}

func phoneGuide(names []string, port int, key string) (string, error) {
	if len(names) == 0 {
		return "No network connection found. Connect the computer to the Wi-Fi and start again.", nil
	}
	links := make([]string, len(names))
	for index, name := range names {
		links[index] = fmt.Sprintf("https://%s:%d", name, port)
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
