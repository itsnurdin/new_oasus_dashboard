// Package rows is the Pipeline Data module (kind: adapter, reads CSV files and the live Single Story views, owns no
// table); see README.md.
package rows

import (
	"log/slog"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/handler"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/repository"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/service"
)

// Dependencies is everything New needs.
type Dependencies struct {
	// RowsDir is the read-only folder of the six CSV files; empty answers empty lists.
	RowsDir string
	// AllColumns appends every other CSV column after the 13 display columns.
	AllColumns bool
	// Database is the read-only session of the live Single Story views (D-48) and of the zone-keyed rows of the zones
	// other than Zone 1; nil serves the CSV rows only and answers those zones empty.
	Database *gorm.DB
	// Logger records an unreadable live switch; nil discards.
	Logger *slog.Logger
}

// Module owns the pipeline handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	var options []service.Option
	if dependencies.Database != nil {
		options = append(options,
			service.WithLive(repository.NewLive(dependencies.Database), dependencies.Logger),
			service.WithZones(repository.NewZones(dependencies.Database), dependencies.Logger),
		)
	}

	return &Module{handler: handler.New(
		service.New(repository.New(dependencies.RowsDir), dependencies.AllColumns, options...),
	)}
}

// RegisterRoutes mounts the pipeline endpoints onto group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the pipeline endpoints on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
