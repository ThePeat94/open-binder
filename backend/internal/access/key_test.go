package access

import (
	"os"
	"path/filepath"
	"regexp"
	"testing"
)

func TestLoadKeyCreatesAPrivateFileOnce(t *testing.T) {
	file := filepath.Join(t.TempDir(), "new", "access-key.txt")
	key, err := LoadKey(file)
	if err != nil || !regexp.MustCompile(`^[A-Z2-9]{12}$`).MatchString(key) {
		t.Fatalf("got %q, %v", key, err)
	}
	if again, err := LoadKey(file); err != nil || again != key {
		t.Errorf("got %q, %v the second time, want %q", again, err, key)
	}
	for path, want := range map[string]os.FileMode{file: 0o600, filepath.Dir(file): 0o700} {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != want {
			t.Errorf("%s has the mode %o, want %o", path, info.Mode().Perm(), want)
		}
	}
}

func TestLoadKeyRefusesAnEmptyFile(t *testing.T) {
	file := filepath.Join(t.TempDir(), "access-key.txt")
	if err := os.WriteFile(file, []byte("\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if key, err := LoadKey(file); err == nil {
		t.Errorf("got the key %q", key)
	}
}
