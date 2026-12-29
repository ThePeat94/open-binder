package httpapi_test

import (
	"net/url"
	"strings"
	"testing"
)

func TestTagRoutesTakeAnyCharacter(t *testing.T) {
	s := newShelf(t)
	s.expect("POST", "/api/tags/change", `{"changes": [{"tag": "Ja/Nein? 50 %", "isSet": true, "cardIds": ["BOLT"]}]}`,
		200, `[{"tag":"Ja/Nein? 50 %","isSet":true,"cardIds":["BOLT"]}]`)
	address := "/api/tags/" + url.PathEscape("Ja/Nein? 50 %")
	s.expect("PATCH", address, `{"name": " 1/2 #1 "}`, 204, "")
	s.expect("GET", "/api/tags", "", 200, `[{"name":"1/2 #1","cards":0,"missing":1}]`)
	s.expect("PATCH", address, `{"name": " 1/2 #1 "}`, 404, `{"error":{"id":"tagGone"}}`)
	s.expect("DELETE", "/api/tags/"+url.PathEscape("1/2 #1"), "", 204, "")
	s.expect("GET", "/api/tags", "", 200, "[]")
}

func TestTagRoutes(t *testing.T) {
	s := newShelf(t)
	address := "/api/tags/" + url.PathEscape("oracle-Lightning Bolt")
	s.expect("PUT", address, `{"tags": [" b ", "A", "a"]}`, 200, `["A","b"]`)
	s.expect("POST", "/api/tags/shared", `{"cardIds": ["BOLT", "RING"]}`, 200,
		`[{"name":"A","isOnAll":false},{"name":"b","isOnAll":false}]`)
	s.expect("POST", "/api/tags/shared", `{"cardIds": []}`, 200, "[]")
	s.expect("POST", "/api/tags/change", `{"changes": []}`, 200, "[]")
	s.expect("PUT", address, `{"tags": []}`, 200, "[]")

	tags := func(count int) string { return `{"tags": ["a"` + strings.Repeat(`, "a"`, count-1) + `]}` }
	s.expect("PUT", address, tags(30), 200, `["a"]`)
	s.refuses("PUT", address, tags(31), `{}`, `{"tags": null}`, `{"tags": [null]}`, `{"tags": [" "]}`, `{"tags": [1]}`,
		`{"tags": ["`+strings.Repeat("x", 41)+`"]}`)
	s.refuses("PATCH", "/api/tags/a", `{}`, `{"name": ""}`, `{"name": null}`)
	s.refuses("POST", "/api/tags/shared", `{}`, `{"cardIds": null}`, `{"cardIds": [null]}`)
	change := `{"tag": "a", "isSet": true, "cardIds": []}`
	s.refuses("POST", "/api/tags/change", `{}`, `{"changes": [null]}`, `{"changes": [{"isSet": true, "cardIds": []}]}`,
		`{"changes": [{"tag": "a", "cardIds": []}]}`, `{"changes": [{"tag": "a", "isSet": true}]}`,
		`{"changes": [`+change+strings.Repeat(", "+change, 100)+`]}`)
}
