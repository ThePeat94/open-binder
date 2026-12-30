package httpapi_test

import (
	"strings"
	"testing"
)

func TestEntryRoutes(t *testing.T) {
	s := newShelf(t)
	s.expect("POST", "/api/entries", `{"cardId": "BOLT"}`, 201, `{"id":1,"collectionId":0,"cardId":"BOLT",`+
		`"finish":"nonfoil","language":"en","condition":"near_mint","quantity":1,"collectionName":"Unsorted","price":0.89,`+
		`"toSort":0}`)
	s.send("POST", "/api/collections", `{"name": "Box"}`)
	s.expect("POST", "/api/entries",
		`{"cardId": "BOLT", "finish": "foil", "language": "de", "condition": "mint", "quantity": 3}`, 201,
		`{"id":2,"collectionId":1,"cardId":"BOLT","finish":"foil","language":"de","condition":"mint","quantity":3,`+
			`"collectionName":"Box","price":1.4,"toSort":0}`)
	s.expect("PATCH", "/api/entries/2", `{"collectionId": 0, "copies": 1}`, 200, `{"id":2,"collectionId":1,`+
		`"cardId":"BOLT","finish":"foil","language":"de","condition":"mint","quantity":2,"collectionName":"Box","price":1.4,`+
		`"toSort":0}`)
	s.expect("PATCH", "/api/entries/3", `{"quantity": 0}`, 200, "null")
	s.expect("POST", "/api/entries/remove", `{"copies": [{"collectionId": 0, "cardId": "BOLT"}]}`, 200,
		`[{"collectionId":0,"cardId":"BOLT","finish":"nonfoil","language":"en","condition":"near_mint","quantity":1,`+
			`"addedAt":"now"}]`)
	s.expect("PATCH", "/api/entries/1", `{"quantity": 0}`, 404, `{"error":{"id":"entryGone"}}`)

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

func TestSortingRoutes(t *testing.T) {
	s := newShelf(t)
	s.send("POST", "/api/collections", `{"name": "Binder"}`)
	s.expect("PUT", "/api/collections/1/binder", `{"columns": 3, "rows": 3, "sheets": 20, "newPages": true,
		"eachCopy": false, "order": [{"by": "set", "desc": false}]}`, 204, "")
	copies := func(quantity string) string {
		return `"copies": [{"collectionId": 1, "cardId": "BOLT", "quantity": ` + quantity + `}]`
	}
	s.expect("POST", "/api/entries/add", `{`+copies("3")+`}`, 204, "")
	s.expect("POST", "/api/entries/sorted", `{`+copies("2")+`, "isSorted": true}`, 204, "")
	s.expect("POST", "/api/entries/sorted", `{`+copies("1")+`, "isSorted": false}`, 204, "")
	if page := s.send("GET", "/api/entries", "").Body.String(); !strings.Contains(page, `"toSort":2`) {
		t.Errorf("got the entries %s", page)
	}
	removed := `[{"collectionId":1,"cardId":"BOLT","finish":"nonfoil","language":"en","condition":"near_mint",` +
		`"quantity":3,"addedAt":"now","toSort":2}]`
	s.expect("POST", "/api/entries/remove", `{`+copies("3")+`}`, 200, removed)
	s.expect("POST", "/api/entries/restore",
		`{"copies": `+strings.Replace(removed, "now", "2020-01-01T00:00:00Z", 1)+`}`, 204, "")
	moved := s.send("POST", "/api/entries/move", `{"moves": [{"collectionId": 1, "cardId": "BOLT", "quantity": 3, "to": 0}]}`)
	if !strings.Contains(moved.Body.String(), `"toSort":2`) {
		t.Errorf("got the moves %s", moved.Body)
	}
	s.refuses("POST", "/api/entries/sorted", `{`+copies("1")+`}`, `{"isSorted": true}`,
		`{"isSorted": true, "copies": [{"cardId": "BOLT"}]}`)
	s.refuses("POST", "/api/entries/restore", strings.Replace(`{"copies": `+removed+`}`, `"toSort":2`, `"toSort":-1`, 1))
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
