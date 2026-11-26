// Package handler serves the pair v1 endpoints under /api/v1/pairs.
package handler

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

const (
	tag            = "Market pairs"
	tagDescription = "Trading pair names and the newest rows of one pair's result table."
	routePrefix    = "/pairs"
)

// Service is what the pair routes need from the service.
type Service interface {
	// List returns the crypto and forex pair names.
	List() (crypto, forex []model.Pair)
	// History returns the newest rows of one pair.
	History(ctx context.Context, name string, limit int) (model.History, error)
}

// Handler serves the pair endpoints.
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

func bindHistory(c *gin.Context) (dto.HistoryInput, error) {
	input, err := validation.Query[dto.HistoryInput](c)
	if err != nil {
		return input, err
	}

	input.PairName = c.Param("pair_name")

	return input, nil
}

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/list", ID: "listPairs", Summary: "Crypto and forex pair names",
		}, route.BindNothing, func(context.Context, route.NoInput) (dto.ListResponse, error) {
			return dto.ToListResponse(h.service.List()), nil
		}),
		route.Read(route.Spec{
			Path: "/:pair_name/history", ID: "getPairHistory", Summary: "Newest rows of one pair",
			Description: "pair_name is matched case-insensitively against the 12 history pairs (amarkets-*, poly-*, fx-*, " +
				"metaq-*); an unknown pair is 400. Cached 120 s.",
			ErrorStatuses: []int{http.StatusBadRequest},
			Documented:    new(dto.HistoryDocumented),
		}, bindHistory, func(ctx context.Context, input dto.HistoryInput) (dto.HistoryResponse, error) {
			limit := service.DefaultLimit
			if input.Limit != nil {
				limit = *input.Limit
			}

			history, err := h.service.History(ctx, input.PairName, limit)
			if err != nil {
				return dto.HistoryResponse{}, err
			}

			return dto.ToHistoryResponse(history), nil
		}),
	}
}
