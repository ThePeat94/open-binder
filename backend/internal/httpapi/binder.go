package httpapi

import (
	"net/http"
	"slices"

	"github.com/ThePeat94/open-binder/internal/collections"
)

func (s *server) readBinder(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	binder, err := collections.ReadBinder(r.Context(), s.DB, id)
	if err != nil {
		return err
	}
	return send(w, http.StatusOK, binder)
}

type binderInput struct {
	Columns  field[int]                `json:"columns"`
	Rows     field[int]                `json:"rows"`
	Order    field[[]binderOrderInput] `json:"order"`
	NewPages field[bool]               `json:"newPages"`
	EachCopy field[bool]               `json:"eachCopy"`
	// The others are not sent by an interface from before 30 December 2026.
	Gaps       field[bool] `json:"gaps"`
	EmptyPages field[bool] `json:"emptyPages"`
	Sheets     field[int]  `json:"sheets"`
}

type binderOrderInput struct {
	By   field[string] `json:"by"`
	Desc field[bool]   `json:"desc"`
}

func (i *binderOrderInput) isValid() bool {
	return i.By.isSet && i.Desc.isSet && isOneOf(i.By, collections.EntrySorts)
}

func (i *binderInput) IsValid() bool {
	orders := i.Order.value
	isWrong := func(order binderOrderInput) bool { return !order.isValid() }
	return i.Columns.isSet && isBetween(i.Columns, 1, collections.MaxPockets) &&
		i.Rows.isSet && isBetween(i.Rows, 1, collections.MaxPockets) &&
		0 < len(orders) && len(orders) <= collections.MaxBinderOrders && !slices.ContainsFunc(orders, isWrong) &&
		i.NewPages.isSet && i.EachCopy.isSet && isBetween(i.Sheets, 0, collections.MaxSheets)
}

func (s *server) setUpBinder(w http.ResponseWriter, r *http.Request) error {
	var body binderInput
	id, err := readWithID(r, maxBody, &body)
	if err != nil {
		return err
	}
	settings := collections.BinderSettings{
		Columns: body.Columns.value, Rows: body.Rows.value, NewPages: body.NewPages.value, EachCopy: body.EachCopy.value,
		Gaps: body.Gaps.or(true), EmptyPages: body.EmptyPages.or(false), Sheets: body.Sheets.or(0),
	}
	for _, order := range body.Order.value {
		settings.Order = append(settings.Order, collections.BinderOrder{By: order.By.value, Desc: order.Desc.value})
	}
	if err := collections.SetUpBinder(r.Context(), s.DB, id, settings); err != nil {
		return err
	}
	return sendNothing(w)
}
