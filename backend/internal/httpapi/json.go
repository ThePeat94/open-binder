package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strconv"

	"github.com/ThePeat94/open-binder/internal/apperr"
)

const (
	maxBody = 1 << 20
	// maxListBody is enough for the exports of other apps.
	maxListBody = 20 << 20
)

func send(w http.ResponseWriter, status int, body any) error {
	encoded, err := json.Marshal(body)
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, err = w.Write(encoded)
	return err
}

func sendNothing(w http.ResponseWriter) error {
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// input is a body that knows whether it is valid. It may also clean itself up, for example trim a name.
type input interface{ IsValid() bool }

// read decodes and checks the body of a request.
func read(r *http.Request, limit int64, body input) error {
	content, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		return err
	}
	if int64(len(content)) > limit {
		return apperr.New(http.StatusRequestEntityTooLarge, "invalidInput", nil)
	}
	isNull := string(bytes.TrimSpace(content)) == "null"
	if isNull || json.Unmarshal(content, body) != nil || !body.IsValid() {
		return apperr.InvalidInput()
	}
	return nil
}

func pathID(r *http.Request) (int, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 32)
	if err != nil {
		return 0, apperr.InvalidInput()
	}
	return int(id), nil
}

func readWithID(r *http.Request, limit int64, body input) (int, error) {
	id, err := pathID(r)
	if err != nil {
		return 0, err
	}
	return id, read(r, limit, body)
}
