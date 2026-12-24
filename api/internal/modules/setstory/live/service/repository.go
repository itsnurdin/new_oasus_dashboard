package service

import (
	"context"
	"time"
)

// DayRow is one row of view sst_live_status (or pipeline_live_status, same columns) as read. The jsonb columns arrive as their JSON text (nil for SQL NULL),
// so the repository stays independent of their inner shape; the service decodes them.
type DayRow struct {
	TradingDay          string
	RunStatus           string
	IsFinalDay          bool
	CoverageComplete    *bool
	Coverage            *string
	RowsServed          int64
	RowsProvisional     int64
	RowsWithdrawn       int64
	LastCycleFinishedAt *time.Time
	LastCutUTC          *time.Time
	Outcome             *string
	Charts              *string
	Alerts              *string
}

// Repository is the persistence the Service needs; every method is one fixed SELECT. zoneName is a
// name of the zone table (package zone), never empty.
type Repository interface {
	// Installed reports whether both views of the zone exist (P3_031 / P3_032; the per-zone views P3_038, P3_043).
	Installed(ctx context.Context, zoneName string) (bool, error)
	// ServingEnabled reads the kill switch of the zone; no row means false.
	ServingEnabled(ctx context.Context, zoneName string) (bool, error)
	// Horizon reads the release horizon 'YYYY-MM-DD' of the ledger; nil when the ledger has none (sst) or it is NULL.
	Horizon(ctx context.Context, zoneName string) (*string, error)
	// Days reads the live days of the zone, newest trading day first, at most MaxDays rows.
	Days(ctx context.Context, zoneName string) ([]DayRow, error)
}
