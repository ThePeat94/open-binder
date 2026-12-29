package httpapi_test

import (
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/ThePeat94/mtg-deck-tracker/internal/cardtest"
	"github.com/ThePeat94/mtg-deck-tracker/internal/httpapi"
	"github.com/ThePeat94/mtg-deck-tracker/internal/store/storetest"
)

const invalidInput = `{"error":{"id":"invalidInput"}}`

// shelf is an app with the sample cards. In requests and answers they have short names.
type shelf struct {
	*testing.T
	handler   http.Handler
	names, id *strings.Replacer
}

var today = regexp.MustCompile(`"20[0-9-]+T[0-9:.]+Z"`)

func newShelf(t *testing.T) shelf {
	t.Helper()
	db, sample := storetest.New(t), cardtest.Sample()
	cardtest.Insert(t, db, sample...)
	var names, ids []string
	for index, name := range []string{"ALPHA", "BOLT", "LIMDUL", "ELF", "RING"} {
		names, ids = append(names, sample[index].ID, name), append(ids, name, sample[index].ID)
	}
	handler := httpapi.New(httpapi.Dependencies{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), DB: db})
	return shelf{t, handler, strings.NewReplacer(names...), strings.NewReplacer(ids...)}
}

func (s shelf) send(method, address, body string) *httptest.ResponseRecorder {
	s.Helper()
	response := httptest.NewRecorder()
	s.handler.ServeHTTP(response, httptest.NewRequest(method, address, strings.NewReader(s.id.Replace(body))))
	return response
}

// expect compares the whole answer. Dates of today are "now" there.
func (s shelf) expect(method, address, body string, status int, want string) {
	s.Helper()
	response := s.send(method, address, body)
	got := s.names.Replace(response.Body.String())
	got = today.ReplaceAllStringFunc(got, func(date string) string {
		if strings.HasPrefix(date, `"2020`) {
			return date
		}
		return `"now"`
	})
	if response.Code != status || got != want {
		s.Errorf("%s %s %.200s\ngot  %d %s\nwant %d %s", method, address, body, response.Code, got, status, want)
	}
}

func (s shelf) refuses(method, address string, bodies ...string) {
	s.Helper()
	for _, body := range bodies {
		s.expect(method, address, body, 400, invalidInput)
	}
}

func TestCollectionRoutes(t *testing.T) {
	s := newShelf(t)
	s.expect("POST", "/api/collections", `{"name": "  Box ", "extra": 1}`, 201,
		`{"id":1,"name":"Box","color":"teal","note":"","pinned":false,"coverCardId":null,"cards":0,"prints":0,"value":0,`+
			`"lastAddedAt":null,"cover":null}`)
	s.expect("PATCH", "/api/collections/1", `{"note": " hi ", "pinned": true, "coverCardId": "BOLT", "color": "pink"}`,
		204, "")
	s.expect("PATCH", "/api/collections/1", `{"name": "Box 2"}`, 204, "")
	list := `[{"id":1,"name":"Box 2","color":"pink","note":"hi","pinned":true,"coverCardId":%s,"cards":0,"prints":0,` +
		`"value":0,"lastAddedAt":null,"cover":%s},{"id":0,"name":"Unsorted","color":"gray","note":"","pinned":false,` +
		`"coverCardId":null,"cards":0,"prints":0,"value":0,"lastAddedAt":null,"cover":null}]`
	s.expect("GET", "/api/collections", "", 200, fmt.Sprintf(list, `"BOLT"`,
		`{"cardId":"BOLT","name":"Lightning Bolt","artist":"Christopher Moeller",`+
			`"image":"https://cards.scryfall.io/display/BOLT.webp","colors":["R"]}`))
	s.expect("PATCH", "/api/collections/1", `{"coverCardId": null}`, 204, "")
	s.expect("GET", "/api/collections", "", 200, fmt.Sprintf(list, "null", "null"))

	s.expect("POST", "/api/entries/add", `{"copies": [{"collectionId": 1, "cardId": "RING", "quantity": 2}]}`, 204, "")
	s.expect("POST", "/api/collections/1/move", `{"to": 0}`, 200, `[{"collectionId":1,"cardId":"RING","finish":"nonfoil",`+
		`"language":"en","condition":"near_mint","quantity":2,"to":0,"addedAt":"now"}]`)
	s.expect("DELETE", "/api/collections/1?keepCards=true", "", 200, "[]")
	s.expect("DELETE", "/api/collections/1?keepCards=true", "", 404, `{"error":{"id":"collectionGone"}}`)
	restored := `{"collection": {"id": 1, "name": "Box", "color": "red", "note": "", "pinned": false, "coverCardId": null},
		"copies": [{"collectionId": 1, "cardId": "RING", "addedAt": "2020-01-02T03:04:05.000Z"}], "keepCards": true}`
	s.expect("POST", "/api/collections/restore", restored, 204, "")
	s.expect("DELETE", "/api/collections/1?keepCards=false", "", 200, `[{"collectionId":1,"cardId":"RING",`+
		`"finish":"nonfoil","language":"en","condition":"near_mint","quantity":1,"addedAt":"2020-01-02T03:04:05.000Z"}]`)
}

func TestCollectionRoutesRefuseInvalidInput(t *testing.T) {
	s := newShelf(t)
	long := strings.Repeat("x", 81)
	s.refuses("POST", "/api/collections", "", "{", "null", "[]", "{}", `{"name": " "}`, `{"name": null}`, `{"name": 1}`,
		`{"name": "`+long+`"}`, `{"name": "a", "color": "nope"}`, `{"name": "a", "color": null}`,
		`{"name": "a", "color": ""}`, `{"name": "a\u0000"}`)
	s.expect("POST", "/api/collections", `{"name": "`+strings.Repeat("\U0001F600", 80)+`"}`, 201,
		`{"id":1,"name":"`+strings.Repeat("\U0001F600", 80)+`","color":"teal","note":"","pinned":false,"coverCardId":null,`+
			`"cards":0,"prints":0,"value":0,"lastAddedAt":null,"cover":null}`)
	s.refuses("PATCH", "/api/collections/1", `{"name": null}`, `{"name": ""}`, `{"note": null}`, `{"pinned": "yes"}`,
		`{"coverCardId": 1}`, `{"note": "`+strings.Repeat("x", 2001)+`"}`)
	s.refuses("PATCH", "/api/collections/x", "{}")
	s.refuses("POST", "/api/collections/1/move", "{}", `{"to": null}`, `{"to": "2"}`, `{"to": 1.5}`)
	s.refuses("DELETE", "/api/collections/1", "")
	s.refuses("DELETE", "/api/collections/1?keepCards=maybe", "")
	collection := `"collection": {"id": 5, "name": "a", "color": "red", "note": "", "pinned": false, "coverCardId": null}`
	s.expect("POST", "/api/collections/restore", `{`+collection+`, "copies": [], "keepCards": false}`, 204, "")
	s.refuses("POST", "/api/collections/restore", "{}", `{`+collection+`, "copies": []}`,
		`{`+collection+`, "keepCards": true}`,
		`{`+strings.Replace(collection, `"id": 5`, `"id": 0`, 1)+`, "copies": [], "keepCards": false}`,
		`{`+strings.Replace(collection, `, "coverCardId": null`, "", 1)+`, "copies": [], "keepCards": false}`,
		`{`+collection+`, "copies": [{"collectionId": 1, "cardId": "RING"}], "keepCards": false}`)
}

func TestEntryRoutes(t *testing.T) {
	s := newShelf(t)
	s.expect("POST", "/api/entries", `{"cardId": "BOLT"}`, 201, `{"id":1,"collectionId":0,"cardId":"BOLT",`+
		`"finish":"nonfoil","language":"en","condition":"near_mint","quantity":1,"collectionName":"Unsorted","price":0.89}`)
	s.send("POST", "/api/collections", `{"name": "Box"}`)
	s.expect("POST", "/api/entries",
		`{"cardId": "BOLT", "finish": "foil", "language": "de", "condition": "mint", "quantity": 3}`, 201,
		`{"id":2,"collectionId":1,"cardId":"BOLT","finish":"foil","language":"de","condition":"mint","quantity":3,`+
			`"collectionName":"Box","price":1.4}`)
	s.expect("PATCH", "/api/entries/2", `{"collectionId": 0, "copies": 1}`, 200, `{"id":2,"collectionId":1,`+
		`"cardId":"BOLT","finish":"foil","language":"de","condition":"mint","quantity":2,"collectionName":"Box","price":1.4}`)
	s.expect("PATCH", "/api/entries/3", `{"quantity": 0}`, 200, "null")
	s.expect("DELETE", "/api/entries/1", "", 204, "")
	s.expect("DELETE", "/api/entries/1", "", 404, `{"error":{"id":"entryGone"}}`)

	copies := `[{"collectionId":1,"cardId":"BOLT","finish":"foil","language":"de","condition":"mint","quantity":2}]`
	dated := strings.Replace(copies, "}]", `,"addedAt":"now"}]`, 1)
	s.expect("GET", "/api/entries/copies?q=bolt&collection=1", "", 200, copies)
	s.expect("GET", "/api/entries/copies?q=ring", "", 200, "[]")
	s.expect("POST", "/api/entries/remove", `{"copies": `+copies+`}`, 200, dated)
	s.expect("POST", "/api/entries/restore", `{"copies": `+strings.Replace(dated, "now", "2020-01-01T00:00:00Z", 1)+`}`,
		204, "")
	s.expect("POST", "/api/entries/move", `{"moves": `+strings.Replace(copies, "}]", `,"to":0}]`, 1)+`}`, 200,
		strings.Replace(copies, "}]", `,"to":0,"addedAt":"2020-01-01T00:00:00.000Z"}]`, 1))
	s.expect("GET", "/api/entries/growth?collection=7", "", 200, `{"days":[],"cards":[]}`)
	s.expect("GET", "/api/entries?collection=1&sort=color", "", 200,
		`{"total":0,"cards":0,"value":0,"sort":"color","groups":{},"entries":[]}`)
	page := s.send("GET", "/api/entries?sort=color&desc=no&limit=1", "").Body.String()
	if !strings.HasPrefix(page, `{"total":1,"cards":2,"value":2.8,"sort":"color","groups":{"R":2},"entries":[{`) {
		t.Errorf("got the entries %s", page)
	}
}

func TestEntryRoutesRefuseInvalidInput(t *testing.T) {
	s := newShelf(t)
	for _, wrong := range []string{
		`"quantity": 0`, `"quantity": 10000`, `"quantity": 1.5`, `"quantity": null`, `"finish": "shiny"`, `"finish": null`,
		`"language": "xx"`, `"condition": ""`, `"collectionId": "1"`, `"collectionId": null`,
	} {
		s.refuses("POST", "/api/entries", `{"cardId": "BOLT", `+wrong+`}`)
		copy := `{"collectionId": 0, "to": 0, "addedAt": "2020-01-01T00:00:00Z", "cardId": "BOLT", ` + wrong + `}`
		for _, name := range []string{"add", "remove", "restore"} {
			s.refuses("POST", "/api/entries/"+name, `{"copies": [`+copy+`]}`)
		}
		s.refuses("POST", "/api/entries/move", `{"moves": [`+copy+`]}`)
		s.refuses("POST", "/api/entries/import/undo", `{"copies": [`+copy+`], "redated": [], "created": []}`)
	}
	s.refuses("POST", "/api/entries", `{}`, `{"cardId": 1}`)
	for _, name := range []string{"add", "remove", "restore", "import/undo"} {
		s.refuses("POST", "/api/entries/"+name, `{}`, `{"copies": null, "redated": [], "created": []}`,
			`{"copies": [null], "redated": [], "created": []}`,
			`{"copies": [{"cardId": "BOLT"}], "redated": [], "created": []}`)
	}
	s.refuses("POST", "/api/entries/restore", `{"copies": [{"collectionId": 0, "cardId": "BOLT"}]}`)
	s.refuses("POST", "/api/entries/move", `{}`, `{"moves": [{"collectionId": 0, "cardId": "BOLT"}]}`)
	s.refuses("POST", "/api/entries/import/undo", `{"copies": [], "redated": []}`, `{"copies": [], "created": []}`,
		`{"copies": [], "redated": [], "created": [null]}`, `{"copies": [], "redated": [null], "created": []}`,
		`{"copies": [], "created": [], "redated": [`+
			`{"collectionId": 0, "cardId": "BOLT", "addedAt": "2020-01-01T00:00:00Z"}]}`)
	s.refuses("PATCH", "/api/entries/1", `{"quantity": -1}`, `{"quantity": null}`, `{"copies": 0}`, `{"language": "xx"}`)
	for _, address := range []string{
		"?limit=0", "?limit=201", "?offset=-1", "?sort=nope", "?desc=maybe", "?collection=x",
		"?q=" + strings.Repeat("x", 501),
	} {
		s.refuses("GET", "/api/entries"+address, "")
	}
	s.refuses("GET", "/api/entries/copies?collection=x", "")
	s.refuses("GET", "/api/entries/growth?collection=x", "")
	s.refuses("GET", "/api/export?collection=x", "")
}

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
