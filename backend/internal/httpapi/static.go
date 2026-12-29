package httpapi

import (
	"fmt"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/apperr"
)

// contentTypes are the ones that are not known on every computer.
var contentTypes = map[string]string{
	".gz":          "application/gzip",
	".js":          "application/javascript; charset=utf-8",
	".md":          "text/markdown; charset=utf-8",
	".webmanifest": "application/manifest+json",
	".woff2":       "font/woff2",
}

// serveInterface answers every unknown path with index.html, because the browser finds the page behind it.
func (s *server) serveInterface(w http.ResponseWriter, r *http.Request) error {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return apperr.NotFound("notFound")
	}
	caching := "public, max-age=0"
	if strings.HasPrefix(r.URL.Path, "/assets/") {
		// The names of these files change with their content.
		caching = "public, max-age=31536000, immutable"
	}
	if s.sendFile(w, r, caching, path.Clean("/"+r.URL.Path)) || s.sendFile(w, r, "public, max-age=0", "index.html") {
		return nil
	}
	return apperr.NotFound("notFound")
}

// sendFile answers false when the built interface has no such file.
func (s *server) sendFile(w http.ResponseWriter, r *http.Request, caching, name string) bool {
	file, err := os.Open(filepath.Join(s.WebRoot, filepath.FromSlash(name)))
	if err != nil {
		return false
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || info.IsDir() {
		return false
	}
	if contentType, ok := contentTypes[path.Ext(name)]; ok {
		w.Header().Set("Content-Type", contentType)
	}
	w.Header().Set("Cache-Control", caching)
	// The date alone would keep browsers on the newer files after going back to an older version.
	w.Header().Set("ETag", fmt.Sprintf(`"%x-%x"`, info.Size(), info.ModTime().UnixMilli()))
	http.ServeContent(w, r, name, info.ModTime(), file)
	return true
}
