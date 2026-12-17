// Package handler serves the v2 trade-orders endpoint under /api/v2/trade.
package handler

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

const (
	tag            = "trade-v2"
	tagDescription = "v2 demo executor orders (MT5 order columns of the TSP Log, Go API only)."
	routePrefix    = "/trade"
)

// Handler serves the orders endpoint and leaves error rendering to the middleware.
type Handler struct {
	service Service
}

// New returns a Handler that calls service.
func New(service Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes mounts the route table under group, which is the /api/v2 group.
func (h *Handler) RegisterRoutes(group *gin.RouterGroup) {
	route.Mount(group, routePrefix, h.routes())
}

// DescribeRoutes adds the route table to reflector as OpenAPI operations under /api/v2.
func (h *Handler) DescribeRoutes(reflector *openapi31.Reflector) error {
	return route.DescribeV2(reflector, routePrefix, tag, tagDescription, h.routes())
}

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/orders", ID: "listTradeOrders",
			Summary: "Demo executor orders, one row per position, with the MT5 terminal columns (TSP Log, D61)",
			Description: "View trade_orders (migration P3_036 over the ledger of P3_035), SELECT only, plus view trade_switch " +
				"for meta.switch (kill, armed, changed_at_et). One row per position; state open, closed (close_source " +
				"ledger or terminal), not_filled (every MT5 value null), unknown or orphan_close; close_attempts counts the " +
				"close intents of the open (the row shows the filled one, else the newest). Mode dry is not listed. Window: " +
				"trading days from..to, at most 366. Order: byte-wise by minute, chart, position_key, idem key. " +
				"time_label is the broker server label as MT5 prints it (Europe/Athens, UTC+2/+3, NOT UTC); time_utc " +
				"and time_et are the same instant, null when the label is a repeated or missing hour without a verified fold. " +
				"A missing view is 503 \"trade ledger not installed\"; a bad parameter or window is 422 naming the parameter.",
		}, route.QueryBind[dto.Input](), func(ctx context.Context, input dto.Input) (dto.Response, error) {
			list, err := h.service.Orders(ctx, input.ToRequest())
			if err != nil {
				return dto.Response{}, err
			}

			return dto.ToResponse(list), nil
		}),
	}
}
