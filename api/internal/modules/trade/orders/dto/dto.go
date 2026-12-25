// Package dto holds the v2 trade-orders wire shapes and their mapper. v2 bodies are {data, meta} with plain JSON
// numbers; a value the ledger did not record is null, never 0.
package dto

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
)

// Input is the query of GET /api/v2/trade/orders. The service validates the values so that every bad parameter is
// named in one 422; the binding only requires from and to.
type Input struct {
	From  string  `query:"from" binding:"required" required:"true" format:"date" description:"First trading day D of the zone (inclusive): the zone day starts at D-1 11:00 (Zone 0), D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date."`
	To    string  `query:"to" binding:"required" required:"true" format:"date" description:"Last trading day D of the zone (inclusive): the zone day starts at D-1 11:00 (Zone 0), D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date. to minus from is at most 365."`
	Chart *string `query:"chart" enum:"peth,pbtc,fxeth,fxbtc,aeth,abtc" description:"Only the rows of this chart. Every chart can have orders (demo scope = all six charts, each executed at amarkets by asset); a chart without orders answers 200 with data []."`
	Zone  *string `query:"zone" binding:"omitempty,max=200" maxLength:"200" default:"Zone 1" description:"Zone name, exact text. Missing, empty or Zone 1: the Zone 1 orders (unchanged). Another zone of the zone table (Zone 0, 0.5, 1, 1.5, 2, 2.5, 3 or 3.5): the orders of that zone only; an empty list while the database has no zone column or no order of the zone. Any other name is 422 naming zone."`
	Limit *int    `query:"limit" minimum:"1" maximum:"5000" default:"1000" description:"Most rows returned; meta.truncated tells when more matched."`
}

// ToRequest maps the input onto the service request.
func (i Input) ToRequest() service.Request {
	return service.Request{From: i.From, To: i.To, Chart: i.Chart, Zone: i.Zone, Limit: i.Limit}
}

// OrderResponse is one demo position. Its fields mirror model.Order one to one; time_label and close_time_label are
// the broker server label as MT5 prints it (Europe/Athens wall clock, NOT UTC), time_utc / time_et the same instant in
// UTC and ET with offset, null together when the label could not be converted.
type OrderResponse struct {
	Chart         string  `json:"chart"`
	TradingDay    string  `json:"trading_day"`
	MinuteET      *string `json:"minute_et"`
	CloseMinuteET *string `json:"close_minute_et"`
	PositionKey   *string `json:"position_key"`
	OpenIdemKey   *string `json:"open_idem_key"`
	CloseIdemKey  *string `json:"close_idem_key"`
	Mode          string  `json:"mode"`
	Inverted      bool    `json:"inverted"`
	LoggedSide    *string `json:"logged_side"`
	Status        *string `json:"status"`
	CloseStatus   *string `json:"close_status"`
	Reason        *string `json:"reason"`
	CloseReason   *string `json:"close_reason"`
	State         string  `json:"state"`
	CloseSource   *string `json:"close_source"`
	CloseAttempts int     `json:"close_attempts"`

	Symbol              *string  `json:"symbol"`
	Ticket              *int64   `json:"ticket"`
	TimeLabel           *string  `json:"time_label"`
	TimeUTC             *string  `json:"time_utc"`
	TimeET              *string  `json:"time_et"`
	Type                *string  `json:"type"`
	Volume              *float64 `json:"volume"`
	PriceOpen           *float64 `json:"price_open"`
	SL                  *float64 `json:"sl"`
	TP                  *float64 `json:"tp"`
	PriceCloseOrCurrent *float64 `json:"price_close_or_current"`
	Swap                *float64 `json:"swap"`
	Commission          *float64 `json:"commission"`
	Profit              *float64 `json:"profit"`
	Fee                 *float64 `json:"fee"`
	Comment             *string  `json:"comment"`

	CloseType       *string `json:"close_type"`
	CloseComment    *string `json:"close_comment"`
	CloseTimeLabel  *string `json:"close_time_label"`
	CloseTimeUTC    *string `json:"close_time_utc"`
	CloseTimeET     *string `json:"close_time_et"`
	DealTicketOpen  *int64  `json:"deal_ticket_open"`
	DealTicketClose *int64  `json:"deal_ticket_close"`
	UpdatedAtET     *string `json:"updated_at_et"`

	LotUnit           *float64 `json:"lot_unit"`
	Margin            *float64 `json:"margin"`
	Equity            *float64 `json:"equity"`
	MarginPctEquity   *float64 `json:"margin_pct_equity"`
	EquityClose       *float64 `json:"equity_close"`
	AccountMarginOpen *float64 `json:"account_margin_open"`

	Zone string `json:"zone"`
}

// SwitchResponse is the order switch: kill true = no order of any kind, armed true = a real order_send is allowed.
type SwitchResponse struct {
	Kill        bool   `json:"kill"`
	Armed       bool   `json:"armed"`
	ChangedAtET string `json:"changed_at_et"`
}

// MetaResponse describes the answer. Truncated is true when more rows matched than the limit; Chart is the filter as
// asked (null when none); AsOfET is the API clock; Switch is null when the view holds no row.
type MetaResponse struct {
	Total     int             `json:"total"`
	Truncated bool            `json:"truncated"`
	From      string          `json:"from"`
	To        string          `json:"to"`
	Chart     *string         `json:"chart"`
	AsOfET    string          `json:"as_of_et"`
	Switch    *SwitchResponse `json:"switch"`
}

// Response is the body of GET /api/v2/trade/orders.
type Response struct {
	Data []OrderResponse `json:"data"`
	Meta MetaResponse    `json:"meta"`
}

// ToResponse maps one list; data is always an array, [] for an empty window.
func ToResponse(list model.List) Response {
	data := make([]OrderResponse, 0, len(list.Orders))
	for _, order := range list.Orders {
		data = append(data, OrderResponse(order))
	}

	var switchState *SwitchResponse
	if list.Switch != nil {
		value := SwitchResponse(*list.Switch)
		switchState = &value
	}

	return Response{
		Data: data,
		Meta: MetaResponse{
			Total: len(data), Truncated: list.Truncated, From: list.From.Format(time.DateOnly),
			To: list.To.Format(time.DateOnly), Chart: list.Chart, AsOfET: list.AsOf.Format(time.RFC3339), Switch: switchState,
		},
	}
}
