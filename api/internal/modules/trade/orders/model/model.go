// Package model holds the demo-order shapes of the trade/orders module. The API never writes them: the ledger tables
// oasus.trade_intent and oasus.trade_exec belong to the executor (oasus_trade), and the views over them to migration
// P3_036 (new_main_dashboard/backend/migrations/oasus/sql, R16).
package model

import "time"

// Order is one row of view trade_orders: one demo position (the open intent, the close intent that targets it and
// the MT5 terminal columns of the entry and exit deal). A nil value is "not recorded" or "not known yet", never zero.
//
// State is open, closed, not_filled, unknown or orphan_close. CloseSource ("ledger" or "terminal") is set only when
// State is closed. CloseAttempts counts every demo close intent that targets the open; the row shows one of them (a
// filled one first, else the newest). Swap, Profit and Fee are nil unless State is closed.
//
// TimeLabel and CloseTimeLabel are the broker SERVER LABEL as the MT5 terminal prints it ("YYYY.MM.DD HH:MM:SS", the
// Europe/Athens wall clock, NOT UTC). TimeUTC / TimeET are the true UTC and the ET (D-28) of the same instant and are
// nil together when the executor could not convert the label. Minute fields are the ET wall clock "YYYY-MM-DD HH:MM"
// of the signal minute.
//
// The six account columns come from the MT5 terminal snapshot of the fill (all nil while it is not recorded, never 0):
// LotUnit is the contract size (units per 1.0 lot), Margin the margin of this trade (USD), Equity the account total
// equity at the START of the trade (the open fill), MarginPctEquity = Margin / Equity * 100 (4 decimals), EquityClose
// the account total equity at the END of the trade (nil until the exit is proven) and AccountMarginOpen the account
// used margin at the open fill.
//
// Chart is the BASE chart (peth..abtc) and Zone is a name of the zone table (migration P3_042; a view without the column
// reads as "Zone 1").
type Order struct {
	Chart         string
	TradingDay    string
	MinuteET      *string
	CloseMinuteET *string
	PositionKey   *string
	OpenIdemKey   *string
	CloseIdemKey  *string
	Mode          string
	Inverted      bool
	LoggedSide    *string
	Status        *string
	CloseStatus   *string
	Reason        *string
	CloseReason   *string
	State         string
	CloseSource   *string
	CloseAttempts int

	Symbol              *string
	Ticket              *int64
	TimeLabel           *string
	TimeUTC             *string
	TimeET              *string
	Type                *string
	Volume              *float64
	PriceOpen           *float64
	SL                  *float64
	TP                  *float64
	PriceCloseOrCurrent *float64
	Swap                *float64
	Commission          *float64
	Profit              *float64
	Fee                 *float64
	Comment             *string

	CloseType       *string
	CloseComment    *string
	CloseTimeLabel  *string
	CloseTimeUTC    *string
	CloseTimeET     *string
	DealTicketOpen  *int64
	DealTicketClose *int64
	UpdatedAtET     *string

	LotUnit           *float64
	Margin            *float64
	Equity            *float64
	MarginPctEquity   *float64
	EquityClose       *float64
	AccountMarginOpen *float64

	Zone string
}

// Switch is the order switch of view trade_switch: Kill true = no order of any kind, Armed true = a real order_send
// is allowed. ChangedAtET is ET with offset. The free-text reason of the switch is not exposed.
type Switch struct {
	Kill        bool
	Armed       bool
	ChangedAtET string
}

// List is the answer of one orders request. Truncated is true when more rows matched than the limit; Switch is nil
// when the view holds no row; Chart is the filter as asked, nil when none.
type List struct {
	Orders    []Order
	Truncated bool
	Switch    *Switch
	From      time.Time
	To        time.Time
	Chart     *string
	AsOf      time.Time
}
