// Package pairs is the market pairs module (kind: adapter, owns no table); its README.md describes the domain.
package pairs

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/service"
)

// Dependencies is everything New needs; a nil Clock reads the wall clock.
type Dependencies struct {
	Database *gorm.DB
	Clock    clock.Clock
}

// Module owns the pairs handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.Database), dependencies.Clock))}
}

// RegisterRoutes mounts the pairs endpoints onto group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the pairs endpoints on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
