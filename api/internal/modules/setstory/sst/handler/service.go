package handler

import (
	"context"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
)

// Service is what the Set Story routes need from the service; the handler declares it, the service satisfies it.
type Service interface {
	// List returns the rows of the filter, newest first.
	List(ctx context.Context, filter service.Filter) ([]model.Record, error)
	// Grouped returns the six charts in gsheet order with their rows.
	Grouped(ctx context.Context, filter service.Filter) ([]service.PairGroup, error)
	// Winners returns the legacy Type 1 winners view.
	Winners(ctx context.Context, filter service.Filter) ([]service.Winner, error)
	// Zones returns the non-empty zones with their counts.
	Zones(ctx context.Context) ([]model.ZoneCount, error)
	// Dates returns the distinct calendar dates of zone (empty = the default zone), newest first.
	Dates(ctx context.Context, zone string) ([]time.Time, error)
}
