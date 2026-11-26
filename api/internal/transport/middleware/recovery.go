package middleware

import (
	"fmt"
	"log/slog"
	"runtime/debug"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// Recovery converts a panic in a handler or inner middleware into the RFC 9457 problem (500), leaving dead-connection panics to Gin.
func Recovery(logger *slog.Logger) gin.HandlerFunc {
	return gin.CustomRecoveryWithWriter(nil, func(c *gin.Context, recovered any) {
		requestID := RequestIDFromContext(c)

		logger.LogAttrs(c.Request.Context(), slog.LevelError, "panic recovered",
			slog.String("method", c.Request.Method),
			slog.String("path", c.Request.URL.Path),
			slog.Any("panic", recovered),
			slog.String("stack", string(debug.Stack())),
		)

		if !c.Writer.Written() {
			response.WriteProblem(c, apperror.Internal(fmt.Errorf("panic: %v", recovered)), requestID)
		}

		c.Abort()
	})
}
