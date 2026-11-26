// Package handler serves the Set Story v1 endpoints under /api/v1/sst.
package handler

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

const (
	tag            = "Set Story"
	tagDescription = "Crypto Set Story rows of table sst (System C output loaded by the guarded SQL migrations). Read only."
	routePrefix    = "/sst"
)

// Handler serves the Set Story endpoints and leaves error rendering to the middleware.
type Handler struct {
	service Service
}

// New returns a Handler that calls service.
func New(service Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes mounts the Set Story route table under group.
func (h *Handler) RegisterRoutes(group *gin.RouterGroup) {
	route.Mount(group, routePrefix, h.routes())
}

// DescribeRoutes adds the Set Story route table to reflector as OpenAPI operations.
func (h *Handler) DescribeRoutes(reflector *openapi31.Reflector) error {
	return route.Describe(reflector, routePrefix, tag, tagDescription, h.routes())
}
