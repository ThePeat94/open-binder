package httpapi_test

import (
	"fmt"
	"strings"
	"testing"
)

func TestBinderRoutes(t *testing.T) {
	s := newShelf(t)
	s.send("POST", "/api/collections", `{"name": "Box"}`)
	s.expect("GET", "/api/collections/1/binder", "", 200, `{"columns":3,"rows":3,"sheets":0,"order":[{"by":"set","desc":false},`+
		`{"by":"number","desc":false}],"newPages":true,"eachCopy":false,"gaps":true,"emptyPages":false,"entries":[],"sets":{}}`)
	settings := `{"columns":4,"rows":1,"sheets":0,"order":[{"by":"price","desc":true}],"newPages":false,"eachCopy":true`
	s.expect("PUT", "/api/collections/1/binder", strings.Replace(settings, `"sheets":0,`, "", 1)+"}", 204, "")
	s.expect("GET", "/api/collections/1/binder", "", 200, settings+`,"gaps":true,"emptyPages":false,"entries":[],"sets":{}}`)
	settings = strings.Replace(settings, `"sheets":0`, `"sheets":20`, 1)
	s.expect("PUT", "/api/collections/1/binder", settings+`,"gaps":false,"emptyPages":true}`, 204, "")
	s.expect("GET", "/api/collections/1/binder", "", 200, settings+`,"gaps":false,"emptyPages":true,"entries":[],"sets":{}}`)

	s.send("POST", "/api/entries/add", `{"copies": [{"collectionId": 1, "cardId": "RING", "quantity": 2}]}`)
	answer := s.names.Replace(s.send("GET", "/api/collections/1/binder", "").Body.String())
	if !strings.Contains(answer, `"cardId":"RING"`) || !strings.Contains(answer, `"name":"Sol Ring"`) {
		t.Errorf("got %s", answer)
	}
	s.expect("GET", "/api/collections/0/binder", "", 409, `{"error":{"id":"unsortedIsFixed"}}`)
	s.expect("GET", "/api/collections/9/binder", "", 404, `{"error":{"id":"collectionGone"}}`)
	s.expect("PUT", "/api/collections/9/binder", settings+"}", 404, `{"error":{"id":"collectionGone"}}`)
}

func TestBinderRoutesRefuseInvalidInput(t *testing.T) {
	s := newShelf(t)
	s.send("POST", "/api/collections", `{"name": "Box"}`)
	body := func(columns, rows, order string) string {
		return fmt.Sprintf(`{"columns":%s,"rows":%s,"order":%s,"newPages":true,"eachCopy":true}`, columns, rows, order)
	}
	byName := `{"by":"name","desc":false}`
	s.expect("PUT", "/api/collections/1/binder", body("1", "6", "["+byName+"]"), 204, "")
	s.refuses("PUT", "/api/collections/1/binder", "{}", body("0", "3", "["+byName+"]"), body("3", "7", "["+byName+"]"),
		body("3", "2.5", "["+byName+"]"), body("3", "3", "[]"), body("3", "3", "null"), body("3", "3", "[null]"),
		body("3", "3", `[{"by":"nope","desc":false}]`), body("3", "3", `[{"by":"name"}]`),
		body("3", "3", "["+strings.Repeat(byName+",", 3)+byName+"]"),
		`{"columns":3,"rows":3,"order":[`+byName+`],"newPages":true}`,
		`{"columns":3,"rows":3,"order":[`+byName+`],"newPages":true,"eachCopy":true,"gaps":null}`,
		`{"columns":3,"rows":3,"sheets":101,"order":[`+byName+`],"newPages":true,"eachCopy":true}`,
		`{"columns":3,"rows":3,"sheets":-1,"order":[`+byName+`],"newPages":true,"eachCopy":true}`)
	s.refuses("GET", "/api/collections/x/binder", "")
}
