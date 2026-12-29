// Package access keeps the key that connects devices with the app.
package access

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

const keyLength = 12

// LoadKey creates the key when there is none yet. Deleting the file and starting again locks out every device.
func LoadKey(file string) (string, error) {
	key, err := ReadKey(file)
	if !errors.Is(err, fs.ErrNotExist) {
		return key, err
	}
	key = rand.Text()[:keyLength]
	if err := os.MkdirAll(filepath.Dir(file), 0o700); err != nil {
		return "", err
	}
	return key, os.WriteFile(file, []byte(key+"\n"), 0o600)
}

// ReadKey never answers an empty key, because that would open the app for everyone.
func ReadKey(file string) (string, error) {
	content, err := os.ReadFile(file)
	if err != nil {
		return "", err
	}
	key := strings.TrimSpace(string(content))
	if key == "" {
		return "", fmt.Errorf("%s holds no key", file)
	}
	return key, nil
}
