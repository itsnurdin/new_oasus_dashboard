package handler

import (
	"context"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

// Service is what the live-status route needs from the service; the handler declares it, the service satisfies it.
type Service interface {
	// Status returns the serving flag and the live days of the zone, or a 503 problem while the views are
	// missing, or a 422 problem for a zone outside the zone table.
	Status(ctx context.Context, zoneName string) (service.Status, error)
}
