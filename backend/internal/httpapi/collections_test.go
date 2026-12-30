package httpapi_test

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/ThePeat94/open-binder/internal/cardtest"
	"github.com/ThePeat94/open-binder/internal/httpapi"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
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
	for index, name := range map[int]string{
		cardtest.AlphaBolt: "ALPHA", cardtest.Bolt: "BOLT", cardtest.LimDul: "LIMDUL", cardtest.Elf: "ELF",
		cardtest.Ring: "RING",
	} {
		names, ids = append(names, sample[index].ID, name), append(ids, name, sample[index].ID)
	}
	handler := httpapi.New(httpapi.Dependencies{Log: slog.New(slog.NewTextHandler(io.Discard, nil)), DB: db})
	return shelf{t, handler, strings.NewReplacer(names...), strings.NewReplacer(ids...)}
}

func (s shelf) send(method, address, body string) *httptest.ResponseRecorder {
	s.Helper()
	response := httptest.NewRecorder()
	request := httptest.NewRequest(method, "http://localhost"+address, strings.NewReader(s.id.Replace(body)))
	s.handler.ServeHTTP(response, request)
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
			`"lastAddedAt":null,"binderSheets":0,"toSort":0,"cover":null}`)
	s.expect("PATCH", "/api/collections/1", `{"note": " hi ", "pinned": true, "coverCardId": "BOLT", "color": "pink"}`,
		204, "")
	s.expect("PATCH", "/api/collections/1", `{"name": "Box 2"}`, 204, "")
	list := `[{"id":1,"name":"Box 2","color":"pink","note":"hi","pinned":true,"coverCardId":%s,"cards":0,"prints":0,` +
		`"value":0,"lastAddedAt":null,"binderSheets":0,"toSort":0,"cover":%s},{"id":0,"name":"Unsorted","color":"gray",` +
		`"note":"","pinned":false,"coverCardId":null,"cards":0,"prints":0,"value":0,"lastAddedAt":null,"binderSheets":0,` +
		`"toSort":0,"cover":null}]`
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

func TestChoosingACover(t *testing.T) {
	s := newShelf(t)
	s.expect("POST", "/api/collections", `{"name": "Box"}`, 201, `{"id":1,"name":"Box","color":"teal","note":"",`+
		`"pinned":false,"coverCardId":null,"cards":0,"prints":0,"value":0,"lastAddedAt":null,"binderSheets":0,"toSort":0,`+
		`"cover":null}`)
	coverIs := func(want string) {
		s.Helper()
		var list []struct{ CoverCardID *string }
		if err := json.Unmarshal(s.send("GET", "/api/collections", "").Body.Bytes(), &list); err != nil {
			s.Fatal(err)
		}
		got := "none"
		if list[0].CoverCardID != nil {
			got = s.names.Replace(*list[0].CoverCardID)
		}
		if got != want {
			s.Errorf("the cover is %s, want %s", got, want)
		}
	}
	s.expect("PATCH", "/api/collections/1", `{"coverCardId": "BOLT"}`, 204, "")
	coverIs("BOLT")
	s.expect("PATCH", "/api/collections/1", `{"note": "On the shelf"}`, 204, "")
	coverIs("BOLT")
	s.expect("PATCH", "/api/collections/1", `{"coverCardId": "gone"}`, 404, `{"error":{"id":"unknownCard"}}`)
	coverIs("BOLT")
	s.expect("PATCH", "/api/collections/1", `{"coverCardId": null}`, 204, "")
	coverIs("none")
}

func TestCollectionRoutesRefuseInvalidInput(t *testing.T) {
	s := newShelf(t)
	long := strings.Repeat("x", 81)
	s.refuses("POST", "/api/collections", "", "{", "null", "[]", "{}", `{"name": " "}`, `{"name": null}`, `{"name": 1}`,
		`{"name": "`+long+`"}`, `{"name": "a", "color": "nope"}`, `{"name": "a", "color": null}`,
		`{"name": "a", "color": ""}`, `{"name": "a\u0000"}`)
	s.expect("POST", "/api/collections", `{"name": "`+strings.Repeat("\U0001F600", 80)+`"}`, 201,
		`{"id":1,"name":"`+strings.Repeat("\U0001F600", 80)+`","color":"teal","note":"","pinned":false,"coverCardId":null,`+
			`"cards":0,"prints":0,"value":0,"lastAddedAt":null,"binderSheets":0,"toSort":0,"cover":null}`)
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
