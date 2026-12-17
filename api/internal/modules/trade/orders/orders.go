// Package orders is the trade/orders module (kind: adapter, owns no table): the real MT5 orders of the demo executor
// for the TSP Log (GET /api/v2/trade/orders, D61). Its README.md describes the domain.
package orders

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
)

// Dependencies is everything New needs; a nil Clock reads the wall clock.
type Dependencies struct {
	Database *gorm.DB
	Clock    clock.Clock
}

// Module owns the orders handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.Database), dependencies.Clock))}
}

// RegisterRoutes mounts the orders endpoint onto group, the /api/v2 group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the orders endpoint on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
