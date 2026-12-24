// Package repository reads the live-ledger views (sst_live_status / sst_live_serving of P3_031, pipeline_live_status /
// pipeline_live_serving of P3_032, and their per-zone twins `*_zone` of P3_038 / P3_043) through fixed Raw().Scan() SELECTs. It never writes.
package repository

import (
	"context"
	"time"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Repository is the GORM-backed read access to the live-status views.
type Repository struct {
	database *gorm.DB
	sql      ledgerStatements
}

var _ service.Repository = (*Repository)(nil)

// New returns a Repository over database that reads the views of ledger; an unknown ledger reads the Set Story views.
func New(database *gorm.DB, ledger Ledger) *Repository {
	sql, ok := ledgers[ledger]
	if !ok {
		sql = ledgers[SetStory]
	}

	return &Repository{database: database, sql: sql}
}

// dayRow is the scan target of sqlDays.
type dayRow struct {
	TradingDay          string     `gorm:"column:trading_day"`
	RunStatus           string     `gorm:"column:run_status"`
	IsFinalDay          bool       `gorm:"column:is_final_day"`
	CoverageComplete    *bool      `gorm:"column:coverage_complete"`
	Coverage            *string    `gorm:"column:coverage"`
	RowsServed          int64      `gorm:"column:rows_served"`
	RowsProvisional     int64      `gorm:"column:rows_provisional"`
	RowsWithdrawn       int64      `gorm:"column:rows_withdrawn"`
	LastCycleFinishedAt *time.Time `gorm:"column:last_cycle_finished_at"`
	LastCutUTC          *time.Time `gorm:"column:last_cut_utc"`
	Outcome             *string    `gorm:"column:outcome"`
	Charts              *string    `gorm:"column:charts"`
	Alerts              *string    `gorm:"column:alerts"`
}

// Installed reports whether both views of the zone exist, asked per request so applying a migration needs no API restart.
func (r *Repository) Installed(ctx context.Context, zoneName string) (bool, error) {
	var row struct {
		Installed bool `gorm:"column:installed"`
	}

	sql, _ := r.sql.of(zoneName)
	if err := r.database.WithContext(ctx).Raw(sql.installed).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Installed, nil
}

// ServingEnabled reads the kill switch of the zone; an empty view reads as false.
func (r *Repository) ServingEnabled(ctx context.Context, zoneName string) (bool, error) {
	var row struct {
		Enabled bool `gorm:"column:enabled"`
	}

	sql, args := r.sql.of(zoneName)
	if err := r.database.WithContext(ctx).Raw(sql.serving, args...).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Enabled, nil
}

// Horizon reads the release horizon of the ledger in the zone; nil for a ledger without one or a NULL horizon.
func (r *Repository) Horizon(ctx context.Context, zoneName string) (*string, error) {
	sql, args := r.sql.of(zoneName)
	if sql.horizon == "" {
		return nil, nil
	}

	var row struct {
		Horizon *string `gorm:"column:horizon_td"`
	}

	if err := r.database.WithContext(ctx).Raw(sql.horizon, args...).Scan(&row).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	return row.Horizon, nil
}

// Days reads the live days of the zone, newest first.
func (r *Repository) Days(ctx context.Context, zoneName string) ([]service.DayRow, error) {
	sql, args := r.sql.of(zoneName)

	var rows []dayRow
	if err := r.database.WithContext(ctx).Raw(sql.days, args...).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	days := make([]service.DayRow, 0, len(rows))
	for _, row := range rows {
		days = append(days, service.DayRow(row))
	}

	return days, nil
}
