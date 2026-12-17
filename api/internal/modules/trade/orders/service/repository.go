package service

import (
	"context"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
)

// Query selects the orders of the trading days From..To (inclusive civil dates). Chart nil means every chart. Limit is
// the most rows the repository returns; the service asks for one more than the caller's limit to detect truncation.
type Query struct {
	From  time.Time
	To    time.Time
	Chart *string
	Limit int
}

// Repository is the persistence the Service needs; every method is one parameterised SELECT on a view.
type Repository interface {
	// Installed reports whether both views trade_orders and trade_switch exist (migrations P3_035 and P3_036 applied).
	Installed(ctx context.Context) (bool, error)
	// Orders reads view trade_orders for query, ordered by signal minute ASC, chart, position key, idem key.
	Orders(ctx context.Context, query Query) ([]model.Order, error)
	// Switch reads the single row of view trade_switch; nil when the view holds none.
	Switch(ctx context.Context) (*model.Switch, error)
}
