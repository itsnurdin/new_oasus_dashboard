// Package rows is the Pipeline Data module (kind: adapter, reads CSV files, owns no table); see README.md.
package rows

import (
	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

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
}

// Module owns the pipeline handler.
type Module struct {
	handler *handler.Handler
}

// New builds the module from its repository, service and handler.
func New(dependencies Dependencies) *Module {
	return &Module{handler: handler.New(service.New(repository.New(dependencies.RowsDir), dependencies.AllColumns))}
}

// RegisterRoutes mounts the pipeline endpoints onto group.
func (m *Module) RegisterRoutes(group *gin.RouterGroup) {
	m.handler.RegisterRoutes(group)
}

// DescribeRoutes documents the pipeline endpoints on reflector.
func (m *Module) DescribeRoutes(reflector *openapi31.Reflector) error {
	return m.handler.DescribeRoutes(reflector)
}
