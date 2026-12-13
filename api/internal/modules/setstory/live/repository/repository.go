// Package repository reads views sst_live_status and sst_live_serving (migration P3_031) through fixed Raw().Scan()
// SELECTs. It never writes.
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
}

var _ service.Repository = (*Repository)(nil)

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	return &Repository{database: database}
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

// Installed reports whether both views exist, asked per request so applying P3_031 needs no API restart.
func (r *Repository) Installed(ctx context.Context) (bool, error) {
	var row struct {
		Installed bool `gorm:"column:installed"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlInstalled).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Installed, nil
}

// ServingEnabled reads the kill switch; an empty view reads as false.
func (r *Repository) ServingEnabled(ctx context.Context) (bool, error) {
	var row struct {
		Enabled bool `gorm:"column:enabled"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlServing).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Enabled, nil
}

// Days reads the live days, newest first.
func (r *Repository) Days(ctx context.Context) ([]service.DayRow, error) {
	var rows []dayRow
	if err := r.database.WithContext(ctx).Raw(sqlDays).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	days := make([]service.DayRow, 0, len(rows))
	for _, row := range rows {
		days = append(days, service.DayRow(row))
	}

	return days, nil
}
