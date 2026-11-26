// Command server is the OASUS dashboard API HTTP entry point.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	// Embeds zoneinfo so the binary never depends on the base image for time zones (distroless static).
	_ "time/tzdata"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"golang.org/x/sync/errgroup"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/config"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/middleware"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/wiring"
)

// All four timeouts bound a slow client; the month-wide pipeline body fits well inside the write timeout.
const (
	readHeaderTimeout = 10 * time.Second
	readTimeout       = 30 * time.Second
	writeTimeout      = 90 * time.Second
	idleTimeout       = 120 * time.Second
	maxHeaderBytes    = 1 << 20

	shutdownTimeout = 15 * time.Second
	bootPingTimeout = 5 * time.Second
)

func main() {
	// Process-wide gin state is set here so no constructor races a goroutine already binding a request.
	gin.SetMode(gin.ReleaseMode)

	if err := wiring.RegisterValidators(); err != nil {
		slog.Error("registering validators", slog.String("error", err.Error()))
		os.Exit(1)
	}

	// Built before config so a config failure is logged; run sets the level once it is known.
	level := new(slog.LevelVar)
	logger := wiring.NewLogger(os.Stdout, level)

	if err := run(logger, level); err != nil {
		logger.Error("server terminated", slog.String("error", err.Error()))
		os.Exit(1)
	}
}

func run(logger *slog.Logger, level *slog.LevelVar) error {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	// A missing .env is normal outside local development.
	_ = godotenv.Load()

	configuration, err := config.Load(os.Environ())
	if err != nil {
		return fmt.Errorf("loading config: %w", err)
	}

	level.Set(configuration.Log.Level)

	behaviour := configuration.Environment.Behaviour()
	appClock := clock.Real()

	database, err := postgres.Open(postgres.Config{DSN: configuration.Postgres.DSN(), Clock: appClock})
	if err != nil {
		return err
	}

	defer closeDatabase(logger, database)

	checkDatabase(ctx, logger, database)
	checkRowsDir(logger, configuration.Pipeline.RowsDir)

	application := wiring.New(wiring.Config{
		Logger:     logger,
		Clock:      appClock,
		Database:   database.DB(),
		RowsDir:    configuration.Pipeline.RowsDir,
		AllColumns: configuration.Pipeline.AllColumns,
	})

	engine, err := api.New(api.Deps{
		Logger:               logger,
		Clock:                appClock,
		Stores:               []api.Store{{Name: "postgres", Resource: database}},
		RelaxSecurityHeaders: behaviour.RelaxSecurityHeaders,
		ServeAPIDocs:         behaviour.ServeAPIDocs,
		TrustedProxies:       configuration.HTTP.TrustedProxies,
		GlobalPerMinute:      configuration.RateLimit.GlobalPerMin,
		Rates:                middleware.NewRateGuard(middleware.NewMemoryLimiter(appClock), logger),
	}, application.Routes)
	if err != nil {
		return fmt.Errorf("building HTTP router: %w", err)
	}

	handler, err := api.Handler(engine)
	if err != nil {
		return fmt.Errorf("building HTTP compression: %w", err)
	}

	server := &http.Server{
		Addr:              configuration.HTTP.Address(),
		Handler:           handler,
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
		MaxHeaderBytes:    maxHeaderBytes,
	}

	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() error { return serve(groupCtx, logger, server) })

	return group.Wait()
}

// checkDatabase logs whether the database answers at boot. A failure does not stop the server: /ready answers 503
// until the database returns, and the CSV-backed Pipeline routes keep working (local CSV viewer mode).
func checkDatabase(ctx context.Context, logger *slog.Logger, database *postgres.Client) {
	pingCtx, cancel := context.WithTimeout(ctx, bootPingTimeout)
	defer cancel()

	if err := database.Ping(pingCtx); err != nil {
		logger.Warn("postgres unreachable at boot; /ready stays 503 until it answers", slog.String("error", err.Error()))

		return
	}

	logger.Info("postgres reachable")
}

func checkRowsDir(logger *slog.Logger, dir string) {
	if dir == "" {
		logger.Warn("OASUS_PIPELINE__ROWS_DIR is empty; the Pipeline Data routes answer empty lists")

		return
	}

	if info, err := os.Stat(dir); err != nil || !info.IsDir() {
		logger.Warn("pipeline rows folder not found; the Pipeline Data routes answer empty lists", slog.String("dir", dir))
	}
}

func closeDatabase(logger *slog.Logger, database *postgres.Client) {
	if err := database.Close(); err != nil {
		logger.Error("closing postgres", slog.String("error", err.Error()))
	}
}

func serve(ctx context.Context, logger *slog.Logger, server *http.Server) error {
	serverErrors := make(chan error, 1)

	go func() {
		logger.Info("server started", slog.String("addr", server.Addr))

		serverErrors <- server.ListenAndServe()
	}()

	select {
	case err := <-serverErrors:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}

		return fmt.Errorf("server error: %w", err)
	case <-ctx.Done():
		logger.Info("shutdown signal received")

		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()

		//nolint:contextcheck // ctx is already done; shutdown needs its own fresh-timeout context
		if err := server.Shutdown(shutdownCtx); err != nil {
			return fmt.Errorf("graceful shutdown: %w", err)
		}

		return nil
	}
}
