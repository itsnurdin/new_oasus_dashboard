// Package handler serves the v2 live-status endpoint under /api/v2/sst.
package handler

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

const (
	tag            = "sst-v2"
	tagDescription = "v2 Set Story endpoints (Go API only). Read only."
	routePrefix    = "/sst"
)

// Handler serves the live-status endpoint and leaves error rendering to the middleware.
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
			Path: "/live-status", ID: "getSstLiveStatus",
			Summary: "Status of the live (provisional) Set Story trading days",
			Description: "Views sst_live_status and sst_live_serving (migration P3_031), SELECT only. days is [] while " +
				"serving is off; instants are ET with offset; data_age_seconds is the API clock minus the last cycle. " +
				"zone names the zone (missing, empty or Zone 1: Zone 1); another zone " +
				"reads the per-zone views (P3_038, P3_043) and meta.zone names the zone of the answer. " +
				"A missing view is 503 \"live ledger not installed\"; an unknown zone is 422.",
		}, route.QueryBind[dto.Input](), func(ctx context.Context, input dto.Input) (dto.StatusResponse, error) {
			status, err := h.service.Status(ctx, input.Zone)
			if err != nil {
				return dto.StatusResponse{}, err
			}

			return dto.ToStatusResponse(status), nil
		}),
	}
}
