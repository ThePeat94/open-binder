// Package apperr holds errors that the person using the app gets to read.
package apperr

import (
	"encoding/json"
	"errors"
	"maps"
	"net/http"
)

// Message is a text of frontend/src/shared/messages.ts with its parameters. The interface puts it into the language of the person.
type Message struct {
	ID     string
	Params Params
}

type Params map[string]any

func NewMessage(id string, params Params) Message { return Message{ID: id, Params: params} }

func (m Message) MarshalJSON() ([]byte, error) {
	fields := make(map[string]any, len(m.Params)+1)
	maps.Copy(fields, m.Params)
	fields["id"] = m.ID
	return json.Marshal(fields)
}

type Error struct {
	Message Message
	Status  int
}

func (e *Error) Error() string {
	if len(e.Message.Params) == 0 {
		return e.Message.ID
	}
	params, err := json.Marshal(e.Message.Params)
	if err != nil {
		return e.Message.ID
	}
	return e.Message.ID + " " + string(params)
}

func New(status int, id string, params Params) *Error {
	return &Error{Message: NewMessage(id, params), Status: status}
}

func BadRequest(id string, params Params) *Error { return New(http.StatusBadRequest, id, params) }
func NotFound(id string) *Error                  { return New(http.StatusNotFound, id, nil) }
func Conflict(id string, params Params) *Error   { return New(http.StatusConflict, id, params) }

// InvalidInput is the answer to everything the interface never sends.
func InvalidInput() *Error { return BadRequest("invalidInput", nil) }

func As(err error) (*Error, bool) {
	var known *Error
	ok := errors.As(err, &known)
	return known, ok
}
