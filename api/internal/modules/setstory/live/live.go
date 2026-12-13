// Package live is the setstory/live module (kind: adapter, owns no table); its README.md describes the domain.
package live

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

// Dependencies is everything New needs; a nil Clock reads the wall clock.
type Dependencies struct {
	Database *gorm.DB
	Clock    clock.Clock
}

// Module owns the live-status handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.Database), dependencies.Clock))}
}

// RegisterRoutes mounts the live-status endpoint onto group, the /api/v2 group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the live-status endpoint on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
