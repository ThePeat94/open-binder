package httpapi_test

import (
	"strings"
	"testing"
)

func TestListRoutes(t *testing.T) {
	s := newShelf(t)
	list := `{"text": "2 Sol Ring\n1 Foo", "to": " Box ", "folders": null, "onlyMissing": true}`
	s.expect("POST", "/api/entries/import/preview", list, 200, `{"source":null,"folders":[],"cards":2,"present":0,`+
		`"redated":0,"problems":[{"line":2,"text":"1 Foo","message":{"id":"unknownCard"},"added":false}]}`)
	result := `{"copies":[{"collectionId":1,"cardId":"RING","finish":"nonfoil","language":"en","condition":"near_mint",` +
		`"quantity":2,"addedAt":"now"}],"redated":[],"created":[1]}`
	s.expect("POST", "/api/entries/import", list, 200, result)
	s.expect("POST", "/api/entries/import", strings.Replace(list, `" Box "`, "1", 1), 200,
		`{"copies":[],"redated":[],"created":[]}`)

	export := s.send("GET", "/api/export?collection=1", "")
	if header := export.Header(); header.Get("Content-Type") != "text/csv; charset=utf-8" ||
		header.Get("Content-Disposition") != `attachment; filename="collection.csv"` ||
		!strings.Contains(export.Body.String(), "Sol Ring") {
		t.Errorf("got the export %v %s", header, export.Body)
	}

	redated := strings.NewReplacer(
		`{"text": "2 Sol Ring\n1 Foo"`, `{"text": "Name,Added\nSol Ring,2020-01-02"`, `" Box "`, "1",
	).Replace(list)
	s.expect("POST", "/api/entries/import/preview", redated, 200,
		`{"source":null,"folders":[],"cards":1,"present":1,"redated":1,"problems":[]}`)
	undo := s.send("POST", "/api/entries/import", redated).Body.String()
	if !strings.HasPrefix(undo, `{"copies":[],"redated":[{"collectionId":1,`) ||
		!strings.Contains(undo, `"quantity":1,"addedAt":"2020-01-02T00:00:00.000Z","before":"20`) {
		t.Errorf("got the import %s", undo)
	}
	s.expect("POST", "/api/entries/import/undo", undo, 204, "")

	s.expect("POST", "/api/entries/import/undo", strings.Replace(result, "now", "2020-01-02T00:00:00.000Z", 1), 204, "")
	s.expect("GET", "/api/entries/copies", "", 200, "[]")
	s.expect("DELETE", "/api/collections/1?keepCards=true", "", 404, `{"error":{"id":"collectionGone"}}`)

	for _, wrong := range []string{`"to": ""`, `"to": 1.5`, `"to": {}`, `"text": null`, `"folders": [null]`,
		`"onlyMissing": 1`} {
		s.refuses("POST", "/api/entries/import", list[:len(list)-1]+", "+wrong+"}")
	}
	s.refuses("POST", "/api/entries/import", `{"to": null, "folders": null, "onlyMissing": true}`,
		`{"text": "", "folders": null, "onlyMissing": true}`, `{"text": "", "to": null, "onlyMissing": true}`,
		`{"text": "", "to": null, "folders": null}`)
}

func TestListsMayBeLong(t *testing.T) {
	s := newShelf(t)
	list := `{"text": "1 Sol Ring", "to": null, "folders": null, "onlyMissing": true}`
	s.expect("POST", "/api/entries/import/preview", list+strings.Repeat(" ", 19<<20), 200,
		`{"source":null,"folders":[],"cards":1,"present":0,"redated":0,"problems":[]}`)
	s.expect("POST", "/api/entries/import/preview", list+strings.Repeat(" ", 20<<20), 413, invalidInput)
	s.expect("POST", "/api/collections", `{"name": "Box"}`+strings.Repeat(" ", 1<<20), 413, invalidInput)
}
