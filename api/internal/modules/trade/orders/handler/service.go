package handler

import (
	"context"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
)

// Service is what the orders route needs from the service; the handler declares it, the service satisfies it.
type Service interface {
	// Orders returns the demo orders of the window and the order switch, or a 422 or 503 problem.
	Orders(ctx context.Context, request service.Request) (model.List, error)
}
