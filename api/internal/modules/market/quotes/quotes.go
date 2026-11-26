// Package quotes is the market quotes module (kind: adapter, owns no table); its README.md describes the domain.
package quotes

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/service"
)

// Dependencies is everything New needs; a nil Clock reads the wall clock.
type Dependencies struct {
	Database *gorm.DB
	Clock    clock.Clock
}

// Module owns the quotes handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.Database), dependencies.Clock))}
}

// RegisterRoutes mounts the quotes endpoints onto group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the quotes endpoints on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
