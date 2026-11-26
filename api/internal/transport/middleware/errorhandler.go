package middleware

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// statusClientClosedRequest mirrors nginx's 499 for the access log only; the connection is already gone.
const statusClientClosedRequest = 499

// ErrorHandler renders the last Gin error as an RFC 9457 problem and logs server faults (ERR-01).
func ErrorHandler(logger *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()

		lastError := c.Errors.Last()
		if lastError == nil {
			return
		}

		if abortOnClientDisconnect(c, logger, lastError.Err) {
			return
		}

		appErr := asAppError(lastError.Err)

		if level, worthLogging := failureLevel(appErr.Kind()); worthLogging {
			logFailure(c, logger, level, appErr)
		}

		if c.Writer.Written() {
			c.Abort()

			return
		}

		response.WriteProblem(c, appErr, RequestIDFromContext(c))
	}
}

// abort queues err for ErrorHandler to render and stops the chain, so one place decides what a rejection looks like.
func abort(c *gin.Context, err error) {
	_ = c.Error(err)
	c.Abort()
}

// asAppError maps any error to an apperror, so internals never reach the wire.
func asAppError(err error) *apperror.Error {
	if appErr, ok := errors.AsType[*apperror.Error](err); ok {
		return appErr
	}

	if errors.Is(err, context.DeadlineExceeded) {
		return apperror.GatewayTimeout(err)
	}

	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		return apperror.PayloadTooLarge(messageBodyTooLarge)
	}

	return apperror.Internal(err)
}

// abortOnClientDisconnect answers a caller who went away with 499 and a warning instead of a false 500.
func abortOnClientDisconnect(c *gin.Context, logger *slog.Logger, err error) bool {
	if !errors.Is(err, context.Canceled) || c.Request.Context().Err() == nil {
		return false
	}

	logger.LogAttrs(c.Request.Context(), slog.LevelWarn, "client disconnected",
		slog.String("method", c.Request.Method),
		slog.String("path", c.Request.URL.Path),
	)

	c.AbortWithStatus(statusClientClosedRequest)

	return true
}

// failureLevel logs a timeout at Warn and every other 5xx at Error; 4xx is left to the access log.
func failureLevel(kind apperror.Kind) (slog.Level, bool) {
	switch {
	case kind == apperror.KindTimeout:
		return slog.LevelWarn, true
	case response.StatusOf(kind) >= http.StatusInternalServerError:
		return slog.LevelError, true
	default:
		return slog.LevelInfo, false
	}
}

func logFailure(c *gin.Context, logger *slog.Logger, level slog.Level, appErr *apperror.Error) {
	attrs := []slog.Attr{
		slog.String("method", c.Request.Method),
		slog.String("path", c.Request.URL.Path),
		slog.Int("status", response.StatusOf(appErr.Kind())),
		slog.Any("error", appErr),
	}

	if dropped := len(c.Errors) - 1; dropped > 0 {
		attrs = append(attrs, slog.Int("errors_dropped", dropped))
	}

	logger.LogAttrs(c.Request.Context(), level, "request failed", attrs...)
}
