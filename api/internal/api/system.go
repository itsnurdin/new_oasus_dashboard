package api

import (
	"context"
	"log/slog"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/sync/errgroup"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

const readyTimeout = 3 * time.Second

const detailStoreUnavailable = "A backing store is unavailable. Try again in a moment."

// probeStatus is the data of a probe answer.
type probeStatus struct {
	Status string `json:"status"`
}

// rootInfo is the v1 GET / body, kept byte-compatible with the FastAPI root.
type rootInfo struct {
	Message string `json:"message"`
	Version string `json:"version"`
	Docs    string `json:"docs"`
	Health  string `json:"health"`
}

func registerRootRoute(engine *gin.Engine) {
	engine.GET("/", func(c *gin.Context) {
		response.V1(c, rootInfo{Message: "Dashboard v2 API", Version: "2.0.0", Docs: "/docs", Health: "/health"})
	})
}

func registerSystemRoutes(engine *gin.Engine, deps Deps) {
	engine.GET("/health", health)
	engine.GET("/ready", readyHandler(deps.Logger, deps.Stores))
}

// health is liveness: it checks nothing external, so a database outage never restarts the container.
func health(c *gin.Context) {
	response.OK(c, probeStatus{Status: "ok"})
}

// readyHandler pings every registered store concurrently under one budget and names a failing store in the log,
// never in the body.
func readyHandler(logger *slog.Logger, stores []Store) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), readyTimeout)
		defer cancel()

		var group errgroup.Group

		for _, store := range stores {
			group.Go(func() error {
				if err := store.Resource.Ping(ctx); err != nil {
					logger.LogAttrs(ctx, slog.LevelError, "readiness check failed",
						slog.String("store", store.Name), slog.String("error", err.Error()))

					return err
				}

				return nil
			})
		}

		if err := group.Wait(); err != nil {
			_ = c.Error(apperror.Unavailable(detailStoreUnavailable, err))

			return
		}

		response.OK(c, probeStatus{Status: "ready"})
	}
}
