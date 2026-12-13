package handler

import (
	"context"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

// Service is what the live-status route needs from the service; the handler declares it, the service satisfies it.
type Service interface {
	// Status returns the serving flag and the live days, or a 503 problem while the views are missing.
	Status(ctx context.Context) (service.Status, error)
}
