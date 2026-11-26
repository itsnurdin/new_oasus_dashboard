// Package handler serves the crypto-test v1 endpoint.
package handler

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

const (
	tag            = "Market quotes"
	tagDescription = "Newest rows of the *_result tables (written by the VM container crypto_live) per timezone variant."
	routePrefix    = "/crypto-test"
)

// Service is what the quotes routes need from the service.
type Service interface {
	// CryptoTest returns the six crypto-test series of a timezone.
	CryptoTest(ctx context.Context, timezone string) (model.Snapshot, error)
}

// Handler serves the quotes endpoints.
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

// bindTimezone reads the timezone path parameter; the service validates it.
func bindTimezone(c *gin.Context) (dto.TimezoneInput, error) {
	return dto.TimezoneInput{Timezone: c.Param("timezone")}, nil
}

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/:timezone", ID: "getCryptoTestSnapshot", Summary: "Crypto-test rows of one timezone",
			Description: "timezone is newyork, mexico or rio (any case). The forex tables are shown under crypto names: " +
				"poly_ethusd = poly_eurusd_result, fx_ethusd = metaq_eurusd_result, ... 100 newest rows each, cached 120 s.",
			ErrorStatuses: []int{http.StatusBadRequest},
			Documented:    new(dto.SnapshotDocumented),
		}, bindTimezone, func(ctx context.Context, input dto.TimezoneInput) (dto.SnapshotResponse, error) {
			snapshot, err := h.service.CryptoTest(ctx, input.Timezone)
			if err != nil {
				return dto.SnapshotResponse{}, err
			}

			return dto.ToSnapshotResponse(snapshot), nil
		}),
	}
}
