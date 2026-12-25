package service

import (
	"context"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
)

// Order names one of the fixed ORDER BY clauses the repository knows; the request never supplies SQL.
type Order uint8

// The orders the v1 routes use.
const (
	// OrderNewestFirst is ORDER BY timestamp DESC, id DESC (KP-004: deterministic same-minute order).
	OrderNewestFirst Order = iota
	// OrderByPairNewestFirst is ORDER BY pair, timestamp DESC, id DESC (grouped view).
	OrderByPairNewestFirst
)

// RecordQuery selects sst rows. An empty Zone or Pair and a nil Window do not filter (the service never sends an empty
// Zone: a missing zone is DefaultZone).
type RecordQuery struct {
	Zone          string
	Window        *Window
	Pair          string
	Order         Order
	WithCreatedAt bool
	// WithMaxCap adds the max_cap and max_cap_cum columns. The repository sets it, only when the table has them.
	WithMaxCap bool
}

// Repository is the persistence the Service needs; every method is one parameterised SELECT.
type Repository interface {
	// Records reads the rows query selects, in query.Order.
	Records(ctx context.Context, query RecordQuery) ([]model.Record, error)
	// WinnerHeads reads one winner row per pair (DISTINCT ON pair, newest first), v1 /winners semantics, in zone.
	WinnerHeads(ctx context.Context, zone string, window *Window) ([]model.Record, error)
	// WinnerChildren reads every row of zone or of the empty zone in window, ORDER BY pair, timestamp ASC.
	WinnerChildren(ctx context.Context, zone string, window *Window) ([]model.Record, error)
	// Zones counts the rows of every non-empty zone, ORDER BY zone.
	Zones(ctx context.Context) ([]model.ZoneCount, error)
	// Dates lists the distinct days (calendar dates, or trading days of another zone) of zone or the empty zone, newest first.
	Dates(ctx context.Context, zone string) ([]time.Time, error)
}
