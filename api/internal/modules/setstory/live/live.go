// Package live is the live-ledger status module (kind: adapter, owns no table): the live Set Story status
// (/api/v2/sst/live-status, P3_031) and the live Single Story status (/api/v2/pipeline/live-status, P3_032, D-48).
// Its README.md describes the domain.
package live

import (
	"errors"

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

// Module owns the two live-status handlers.
type Module struct {
	sst      *handler.Handler
	pipeline *handler.PipelineHandler
}

// New builds the module: one repository, service and handler per ledger.
func New(dependencies Dependencies) *Module {
	return &Module{
		sst: handler.New(service.New(repository.New(dependencies.Database, repository.SetStory), dependencies.Clock)),
		pipeline: handler.NewPipeline(
			service.New(repository.New(dependencies.Database, repository.Pipeline), dependencies.Clock),
		),
	}
}

// RegisterRoutes mounts both live-status endpoints onto group, the /api/v2 group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.sst.RegisterRoutes(group)
	m.pipeline.RegisterRoutes(group)
}

// DescribeRoutes documents both live-status endpoints on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return errors.Join(m.sst.DescribeRoutes(reflector), m.pipeline.DescribeRoutes(reflector))
}
