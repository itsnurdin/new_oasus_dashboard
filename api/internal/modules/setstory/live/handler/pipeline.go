package handler

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

const (
	pipelineTag            = "pipeline-v2"
	pipelineTagDescription = "v2 Pipeline Data / Single Story endpoints (Go API only). Read only."
	pipelineRoutePrefix    = "/pipeline"
)

// PipelineHandler serves the live Single Story status endpoint (D-48) and leaves error rendering to the middleware.
type PipelineHandler struct {
	service Service
}

// NewPipeline returns a PipelineHandler that calls service (a Service over the pipeline ledger).
func NewPipeline(service Service) *PipelineHandler {
	return &PipelineHandler{service: service}
}

// RegisterRoutes mounts the route table under group, which is the /api/v2 group.
func (h *PipelineHandler) RegisterRoutes(group *gin.RouterGroup) {
	route.Mount(group, pipelineRoutePrefix, h.routes())
}

// DescribeRoutes adds the route table to reflector as OpenAPI operations under /api/v2.
func (h *PipelineHandler) DescribeRoutes(reflector *openapi31.Reflector) error {
	return route.DescribeV2(reflector, pipelineRoutePrefix, pipelineTag, pipelineTagDescription, h.routes())
}

func (h *PipelineHandler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/live-status", ID: "getPipelineLiveStatus",
			Summary: "Status of the live (provisional) Single Story trading days",
			Description: "Views pipeline_live_status and pipeline_live_serving (migration P3_032), SELECT only. days is [] " +
				"and horizon_td is null while serving is off; instants are ET with offset; data_age_seconds is the API " +
				"clock minus the last cycle. zone names the zone (missing, empty or Zone 1: Zone 1); another zone " +
				"reads the per-zone views (P3_038, P3_043) and meta.zone names the zone of the answer. " +
				"A missing view is 503 \"live ledger not installed\"; an unknown zone is 422.",
		}, route.QueryBind[dto.Input](), func(ctx context.Context, input dto.Input) (dto.PipelineStatusResponse, error) {
			status, err := h.service.Status(ctx, input.Zone)
			if err != nil {
				return dto.PipelineStatusResponse{}, err
			}

			return dto.ToPipelineStatusResponse(status), nil
		}),
	}
}
