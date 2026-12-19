// Package repository reads table candles_m1 through parameterised Raw().Scan() SELECTs. It never writes.
package repository

import (
	"context"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Repository is the GORM-backed read access to candles_m1.
type Repository struct {
	database *gorm.DB
}

var _ service.Repository = (*Repository)(nil)

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	return &Repository{database: database}
}

// candleRow is the scan target; numeric columns are cast to float8 and a NULL volume stays nil.
type candleRow struct {
	BucketOpen string   `gorm:"column:bucket_open"`
	Open       float64  `gorm:"column:open"`
	High       float64  `gorm:"column:high"`
	Low        float64  `gorm:"column:low"`
	Close      float64  `gorm:"column:close"`
	Volume     *float64 `gorm:"column:volume"`
	Spread     *int     `gorm:"column:spread"`
}

// Available reports whether table candles_m1 exists, asked per request so a later load needs no restart.
func (r *Repository) Available(ctx context.Context) (bool, error) {
	var row struct {
		Available bool `gorm:"column:available"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlAvailable).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.Available, nil
}

// hasSpread reports whether candles_m1 has the spread column (migration 085), asked per request like Available so
// the migration needs no API restart.
func (r *Repository) hasSpread(ctx context.Context) (bool, error) {
	var row struct {
		HasSpread bool `gorm:"column:has_spread"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlHasSpread).Scan(&row).Error; err != nil {
		return false, postgres.ReadError(err)
	}

	return row.HasSpread, nil
}

// Candles aggregates the stored minutes of query into buckets aligned to the zone day start (17:00 ET for Zone 1).
func (r *Repository) Candles(ctx context.Context, query service.Query) ([]model.Candle, error) {
	withSpread, err := r.hasSpread(ctx)
	if err != nil {
		return nil, err
	}

	statement, args, err := buildCandles(query, withSpread)
	if err != nil {
		return nil, err
	}

	var rows []candleRow
	if err := r.database.WithContext(ctx).Raw(statement, args...).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	candles := make([]model.Candle, 0, len(rows))
	for _, scanned := range rows {
		candles = append(candles, model.Candle{
			Time: scanned.BucketOpen, Open: scanned.Open, High: scanned.High, Low: scanned.Low, Close: scanned.Close,
			Volume: scanned.Volume, Spread: scanned.Spread,
		})
	}

	return candles, nil
}

// Bounds returns the ET clock of the earliest and latest stored minute of chart; both are nil when it has none.
func (r *Repository) Bounds(ctx context.Context, chart string) (first, last *string, err error) {
	var row struct {
		FirstClock *string `gorm:"column:first_clock"`
		LastClock  *string `gorm:"column:last_clock"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlBounds, chart).Scan(&row).Error; err != nil {
		return nil, nil, postgres.ReadError(err)
	}

	return row.FirstClock, row.LastClock, nil
}
