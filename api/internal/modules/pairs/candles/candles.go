// Package candles is the pairs/candles module (kind: adapter, owns no table); its README.md describes the domain.
package candles

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

// Dependencies is everything New needs.
type Dependencies struct {
	Database *gorm.DB
}

// Module owns the candles handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.Database)))}
}

// RegisterRoutes mounts the candles endpoint onto group, the /api/v2 group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the candles endpoint on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
