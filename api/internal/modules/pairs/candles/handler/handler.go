// Package handler serves the v2 candles endpoint under /api/v2/pairs.
package handler

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

const (
	tag            = "pairs-v2"
	tagDescription = "v2 chart price series read from table candles_m1 (System A 1-minute archive). Read only."
	routePrefix    = "/pairs"
)

// Handler serves the candles endpoint and leaves error rendering to the middleware.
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

func bindCandles(c *gin.Context) (dto.Input, error) {
	input, err := validation.Query[dto.Input](c)
	if err != nil {
		return input, err
	}

	input.Chart = c.Param("chart")

	return input, nil
}

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/:chart/candles", ID: "getPairCandles", Summary: "OHLC candles of one chart",
			Description: "1-minute bars of table candles_m1 aggregated to tf-minute buckets aligned to the zone day start (17:00 ET for Zone 1); time is the " +
				"bucket open on the ET clock (D19). Window [from-1 17:00 ET, to 17:00 ET), at most 31 trading days; optional zone " +
				"(default Zone 1): Zone 2 is [from-1 23:00 ET, to 23:00 ET), Zone 3 [from 05:00 ET, to+1 05:00 ET), buckets from the zone day start, " +
				"meta.zone only for a non-default zone. A bucket with no stored minute is absent. An unknown chart is 404, a " +
				"bad window, tf or a zone without a configured clock 422, a missing table 503 \"price feed not loaded\".",
			ErrorStatuses: []int{http.StatusNotFound},
		}, bindCandles, func(ctx context.Context, input dto.Input) (dto.SeriesResponse, error) {
			series, err := h.service.Candles(ctx, input.ToRequest())
			if err != nil {
				return dto.SeriesResponse{}, err
			}

			return dto.ToSeriesResponse(series), nil
		}),
	}
}
