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

// Repository is the persistence the Service needs; every method is one fixed, parameterless SELECT.
type Repository interface {
	// Installed reports whether both views sst_live_status and sst_live_serving exist (migration P3_031 applied).
	Installed(ctx context.Context) (bool, error)
	// ServingEnabled reads the kill switch from view sst_live_serving; no row means false.
	ServingEnabled(ctx context.Context) (bool, error)
	// Horizon reads the release horizon 'YYYY-MM-DD' of the ledger; nil when the ledger has none (sst) or it is NULL.
	Horizon(ctx context.Context) (*string, error)
	// Days reads view sst_live_status, newest trading day first, at most MaxDays rows.
	Days(ctx context.Context) ([]DayRow, error)
}
