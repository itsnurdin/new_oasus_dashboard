// Package repository reads the views trade_orders and trade_switch (migration P3_036) through parameterised
// Raw().Scan() SELECTs. It never writes and never reads a ledger table.
package repository

import (
	"context"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Repository is the GORM-backed read access to the trade views.
type Repository struct {
	database *gorm.DB
}

var _ service.Repository = (*Repository)(nil)

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	return &Repository{database: database}
}

// orderRow is the scan target of the orders SELECT; every column of the view is read as stored.
type orderRow struct {
	Chart         string  `gorm:"column:chart"`
	TradingDay    string  `gorm:"column:trading_day"`
	MinuteET      *string `gorm:"column:minute_et"`
	CloseMinuteET *string `gorm:"column:close_minute_et"`
	PositionKey   *string `gorm:"column:position_key"`
	OpenIdemKey   *string `gorm:"column:open_idem_key"`
	CloseIdemKey  *string `gorm:"column:close_idem_key"`
	Mode          string  `gorm:"column:mode"`
	Inverted      bool    `gorm:"column:inverted"`
	LoggedSide    *string `gorm:"column:logged_side"`
	Status        *string `gorm:"column:status"`
	CloseStatus   *string `gorm:"column:close_status"`
	Reason        *string `gorm:"column:reason"`
	CloseReason   *string `gorm:"column:close_reason"`
	State         string  `gorm:"column:state"`
	CloseSource   *string `gorm:"column:close_source"`
	CloseAttempts int     `gorm:"column:close_attempts"`

	Symbol              *string  `gorm:"column:symbol"`
	Ticket              *int64   `gorm:"column:ticket"`
	TimeLabel           *string  `gorm:"column:time_label"`
	TimeUTC             *string  `gorm:"column:time_utc"`
	TimeET              *string  `gorm:"column:time_et"`
	Type                *string  `gorm:"column:type"`
	Volume              *float64 `gorm:"column:volume"`
	PriceOpen           *float64 `gorm:"column:price_open"`
	SL                  *float64 `gorm:"column:sl"`
	TP                  *float64 `gorm:"column:tp"`
	PriceCloseOrCurrent *float64 `gorm:"column:price_close_or_current"`
	Swap                *float64 `gorm:"column:swap"`
	Commission          *float64 `gorm:"column:commission"`
	Profit              *float64 `gorm:"column:profit"`
	Fee                 *float64 `gorm:"column:fee"`
	Comment             *string  `gorm:"column:comment"`

	CloseType       *string `gorm:"column:close_type"`
	CloseComment    *string `gorm:"column:close_comment"`
	CloseTimeLabel  *string `gorm:"column:close_time_label"`
	CloseTimeUTC    *string `gorm:"column:close_time_utc"`
	CloseTimeET     *string `gorm:"column:close_time_et"`
	DealTicketOpen  *int64  `gorm:"column:deal_ticket_open"`
	DealTicketClose *int64  `gorm:"column:deal_ticket_close"`
	UpdatedAtET     *string `gorm:"column:updated_at_et"`

	LotUnit           *float64 `gorm:"column:lot_unit"`
	Margin            *float64 `gorm:"column:margin"`
	Equity            *float64 `gorm:"column:equity"`
	MarginPctEquity   *float64 `gorm:"column:margin_pct_equity"`
	EquityClose       *float64 `gorm:"column:equity_close"`
	AccountMarginOpen *float64 `gorm:"column:account_margin_open"`

	Zone string `gorm:"column:zone"`
}

// switchRow is the scan target of the switch SELECT.
type switchRow struct {
	Kill        bool   `gorm:"column:kill"`
	Armed       bool   `gorm:"column:armed"`
	ChangedAtET string `gorm:"column:changed_at_et"`
}

// Installed reports whether both views exist, asked per request so applying P3_036 needs no API restart.
func (r *Repository) Installed(ctx context.Context) (bool, error) {
	var row struct {
		Installed bool `gorm:"column:installed"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlInstalled).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Installed, nil
}

// HasZoneColumn reports whether view trade_orders has the column zone (migration P3_042), asked per request.
func (r *Repository) HasZoneColumn(ctx context.Context) (bool, error) {
	var row struct {
		HasZone bool `gorm:"column:has_zone"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlZoneColumn).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.HasZone, nil
}

// Orders reads view trade_orders for query, ordered byte-wise (COLLATE "C") by signal minute ASC, chart, position key (NULLS LAST), idem key.
func (r *Repository) Orders(ctx context.Context, query service.Query) ([]model.Order, error) {
	statement, args := buildOrders(query)

	var rows []orderRow
	if err := r.database.WithContext(ctx).Raw(statement, args...).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	orders := make([]model.Order, 0, len(rows))
	for _, row := range rows {
		orders = append(orders, model.Order(row))
	}

	return orders, nil
}

// Switch reads the single row of view trade_switch; nil when the view holds none.
func (r *Repository) Switch(ctx context.Context) (*model.Switch, error) {
	var rows []switchRow
	if err := r.database.WithContext(ctx).Raw(sqlSwitch).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	if len(rows) == 0 {
		return nil, nil
	}

	state := model.Switch(rows[0])

	return &state, nil
}
