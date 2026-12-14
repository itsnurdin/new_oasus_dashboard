// Package handler serves the Pipeline Data v1 endpoints under /api/v1/pipeline.
package handler

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

const (
	tag            = "Pipeline"
	tagDescription = "System B Single Story CSV rows ({chart}_V5_maincrypto.csv) from the read-only rows folder; the " +
		"live Single Story rows above the release horizon from view pipeline_live_row while its switch is on (D-48)."
	routePrefix = "/pipeline"
)

// Service is what the pipeline routes need from the service.
type Service interface {
	// Columns returns the columns every row carries.
	Columns(ctx context.Context) ([]string, error)
	// Live reads the live Single Story switch once per request (D-48); serving off is the zero value.
	Live(ctx context.Context) (model.Live, error)
	// Rows returns the rows of chart in span, oldest first, at most limit, with the live rows while live is enabled.
	Rows(
		ctx context.Context, chart model.Chart, span model.Range, limit int, columns []string, live model.Live,
	) ([]model.Row, error)
}

// Handler serves the pipeline endpoints.
type Handler struct {
	service Service
}

// New returns a Handler that calls service.
func New(service Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes mounts the route table under group.
func (h *Handler) RegisterRoutes(group *gin.RouterGroup) {
	route.Mount(group, routePrefix, h.routes())
}

// DescribeRoutes adds the route table to reflector.
func (h *Handler) DescribeRoutes(reflector *openapi31.Reflector) error {
	return route.Describe(reflector, routePrefix, tag, tagDescription, h.routes())
}

func bindChart(c *gin.Context) (dto.ChartInput, error) {
	query, err := validation.Query[dto.RangeQuery](c)
	if err != nil {
		return dto.ChartInput{}, err
	}

	return dto.ChartInput{RangeQuery: query, Chart: c.Param("pair")}, nil
}

func limitOf(query dto.RangeQuery) int {
	if query.Limit == nil {
		return service.DefaultLimit
	}

	return *query.Limit
}

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/all", ID: "listPipelineAll", Summary: "Pipeline rows of the six charts",
			Description: "Charts in the order aeth, abtc, peth, pbtc, fxeth, fxbtc; each filtered on time[:10], sorted by " +
				"time ascending, then capped at limit.",
			Documented: new(dto.AllDocumented),
		}, route.QueryBind[dto.RangeQuery](), h.all),
		route.Read(route.Spec{
			Path: "/:pair", ID: "listPipelinePair", Summary: "Pipeline rows of one chart",
			Description:   "pair is one of aeth, abtc, peth, pbtc, fxeth, fxbtc; anything else is 404.",
			ErrorStatuses: []int{http.StatusNotFound},
			Documented:    new(dto.ChartDocumented),
		}, bindChart, h.chart),
	}
}

func (h *Handler) all(ctx context.Context, query dto.RangeQuery) (dto.AllResponse, error) {
	columns, err := h.service.Columns(ctx)
	if err != nil {
		return dto.AllResponse{}, err
	}

	live, err := h.service.Live(ctx)
	if err != nil {
		return dto.AllResponse{}, err
	}

	charts := model.Charts()
	data := make(response.Object, 0, len(charts))
	names := make([]string, 0, len(charts))
	total := 0

	for _, chart := range charts {
		rows, err := h.service.Rows(ctx, chart, dto.ToRange(query), limitOf(query), columns, live)
		if err != nil {
			return dto.AllResponse{}, err
		}

		data = append(data, response.Member{Key: string(chart), Value: dto.ToObjects(rows)})
		names = append(names, string(chart))
		total += len(rows)
	}

	return dto.AllResponse{
		Data: data, Pairs: names, Columns: columns, DateFrom: query.DateFrom, DateTo: query.DateTo, Total: total,
	}, nil
}

func (h *Handler) chart(ctx context.Context, input dto.ChartInput) (dto.ChartResponse, error) {
	chart, err := service.ParseChart(input.Chart)
	if err != nil {
		return dto.ChartResponse{}, err
	}

	columns, err := h.service.Columns(ctx)
	if err != nil {
		return dto.ChartResponse{}, err
	}

	live, err := h.service.Live(ctx)
	if err != nil {
		return dto.ChartResponse{}, err
	}

	rows, err := h.service.Rows(ctx, chart, dto.ToRange(input.RangeQuery), limitOf(input.RangeQuery), columns, live)
	if err != nil {
		return dto.ChartResponse{}, err
	}

	return dto.ChartResponse{
		Pair: string(chart), Data: dto.ToObjects(rows), Columns: columns,
		DateFrom: input.DateFrom, DateTo: input.DateTo, Count: len(rows),
	}, nil
}
