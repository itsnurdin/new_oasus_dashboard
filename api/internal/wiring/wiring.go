// Package wiring is the composition root below cmd: it builds every module by hand (no DI container) and the logger.
package wiring

import (
	"io"
	"log/slog"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/middleware"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

// Config is everything the modules need; cmd/server fills it from the loaded configuration.
type Config struct {
	Logger *slog.Logger
	Clock  clock.Clock
	// Database is the read-only session; nil is allowed for exportopenapi, which never serves a request.
	Database *gorm.DB
	// RowsDir and AllColumns configure the Pipeline Data module.
	RowsDir    string
	AllColumns bool
}

// App is the built module graph.
type App struct {
	Routes api.Routes
}

// New builds every module: the v1 modules under /api/v1 and the v2 modules under /api/v2. It touches no store, so building never fails and never dials.
func New(config Config) *App {
	return &App{Routes: api.Routes{Mountable: []api.Module{
		sst.New(sst.Dependencies{Database: config.Database}),
		pairs.New(pairs.Dependencies{Database: config.Database, Clock: config.Clock}),
		quotes.New(quotes.Dependencies{Database: config.Database, Clock: config.Clock}),
		rows.New(rows.Dependencies{
			RowsDir: config.RowsDir, AllColumns: config.AllColumns, Database: config.Database, Logger: config.Logger,
		}),
	}, MountableV2: []api.Module{
		candles.New(candles.Dependencies{Database: config.Database}),
		live.New(live.Dependencies{Database: config.Database, Clock: config.Clock}),
		orders.New(orders.Dependencies{Database: config.Database, Clock: config.Clock}),
	}}}
}

// RegisterValidators installs the process-wide validator settings once; cmd/server calls it before serving.
func RegisterValidators() error {
	return validation.Register()
}

// NewLogger returns the JSON logger whose records carry the request id; level is set once config is known.
func NewLogger(writer io.Writer, level *slog.LevelVar) *slog.Logger {
	return slog.New(middleware.LogHandler(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: level})))
}
