// Package config reads the settings from environment variables.
package config

import (
	"errors"
	"fmt"
	"path/filepath"
	"strconv"
	"strings"
)

type Config struct {
	DatabaseURL string
	Port        int
	// PhonePort answers the requests of phones, which need the key. The interface passes them on.
	PhonePort int
	// ListenAddress only counts with an access key. Without one, only this computer may reach the app.
	ListenAddress string
	// DataDir holds the access key and the certificates for phones.
	DataDir string
	// MetricsAddress is where Prometheus can fetch numbers about the program, without a key. Empty means nowhere.
	MetricsAddress string
	// UpstreamURL answers instead of Scryfall and MTGJSON in tests.
	UpstreamURL string
}

// Load reports every invalid setting at once, so that nobody has to fix them one restart at a time.
func Load(getenv func(string) string) (Config, error) {
	var problems []error
	text := func(key, fallback string) string {
		if value := strings.TrimSpace(getenv(key)); value != "" {
			return value
		}
		return fallback
	}
	port := func(key string, fallback int) int {
		value := text(key, "")
		if value == "" {
			return fallback
		}
		number, err := strconv.Atoi(value)
		if err != nil || number < 0 || number > 65535 {
			problems = append(problems, fmt.Errorf("%s is not a port: %q", key, value))
		}
		return number
	}
	cfg := Config{
		DatabaseURL:    text("DATABASE_URL", ""),
		Port:           port("PORT", 4602),
		PhonePort:      port("PHONE_PORT", 4603),
		ListenAddress:  text("LISTEN_ADDRESS", "127.0.0.1"),
		DataDir:        text("DATA_DIR", "data"),
		MetricsAddress: text("METRICS_ADDRESS", ""),
		UpstreamURL:    text("UPSTREAM_URL", ""),
	}
	if cfg.DatabaseURL == "" {
		problems = append(problems, errors.New("DATABASE_URL is not set"))
	}
	return cfg, errors.Join(problems...)
}

func (c Config) AccessKeyFile() string { return filepath.Join(c.DataDir, "access-key.txt") }
