package service

import (
	"context"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
)

// Query selects the candles of one chart: tf-minute buckets of the stored minutes in [Start, End). Start and End are
// instants; the repository never reads the ET clock of the request, only of the stored minutes. Zone is the exact name
// of a non-default zone and "" for Zone 1 (so the zero Query is Zone 1); it picks the bucket origin and the dead window.
type Query struct {
	Chart string
	TF    int
	Zone  string
	Start time.Time
	End   time.Time
}

// Repository is the persistence the Service needs; every method is one parameterised SELECT.
type Repository interface {
	// Available reports whether table candles_m1 exists (the price feed is loaded).
	Available(ctx context.Context) (bool, error)
	// Candles aggregates the stored minutes of query into buckets aligned to the zone day start (17:00 ET for Zone 1), without the dead-window minutes of the zone, ordered by bucket open ASC. A
	// bucket without a stored minute is absent.
	Candles(ctx context.Context, query Query) ([]model.Candle, error)
	// Bounds returns the ET clock of the earliest and latest stored minute of chart, or nil when it has none.
	Bounds(ctx context.Context, chart string) (first, last *string, err error)
}
