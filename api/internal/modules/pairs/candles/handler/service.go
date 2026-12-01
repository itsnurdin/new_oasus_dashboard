package handler

import (
	"context"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

// Service is what the candles route needs from the service; the handler declares it, the service satisfies it.
type Service interface {
	// Candles returns the series of one chart for the request, or a 404, 422 or 503 problem.
	Candles(ctx context.Context, request service.Request) (model.Series, error)
}
