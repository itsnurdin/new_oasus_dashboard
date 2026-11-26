// Package middleware holds the global Gin chain: correlation id, client address, access log, recovery, problem
// rendering, security headers, cache policy, body limit, rate limit and compression.
package middleware

import (
	"context"
	"log/slog"
	"uuid"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/requestid"
)

// requestIDKey names the correlation ID on the Gin context and in every log record.
const requestIDKey = "request_id"

// RequestID assigns every request a correlation ID, honoring an inbound X-Request-ID only when it is a UUID.
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		id := safeRequestID(c.GetHeader(requestid.Header))

		c.Set(requestIDKey, id)
		c.Header(requestid.Header, id)
		c.Request = c.Request.WithContext(requestid.With(c.Request.Context(), id))

		c.Next()
	}
}

// RequestIDFromContext returns the correlation ID assigned to the request, or the empty string if RequestID did not run.
func RequestIDFromContext(c *gin.Context) string {
	return c.GetString(requestIDKey)
}

// LogHandler wraps a slog.Handler so records logged with a request context carry its correlation ID.
func LogHandler(next slog.Handler) slog.Handler {
	return &requestIDHandler{next: next}
}

type requestIDHandler struct {
	next slog.Handler
}

func (h *requestIDHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *requestIDHandler) Handle(ctx context.Context, record slog.Record) error {
	if id := requestid.From(ctx); id != "" {
		record.AddAttrs(slog.String(requestIDKey, id))
	}

	return h.next.Handle(ctx, record)
}

func (h *requestIDHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return &requestIDHandler{next: h.next.WithAttrs(attrs)}
}

func (h *requestIDHandler) WithGroup(name string) slog.Handler {
	return &requestIDHandler{next: h.next.WithGroup(name)}
}

// safeRequestID returns the inbound ID in canonical form when it parses as a UUID and a fresh one otherwise, which
// keeps a client from injecting control characters into logs.
func safeRequestID(inbound string) string {
	parsed, err := uuid.Parse(inbound)
	if err != nil {
		return uuid.NewV7().String()
	}

	return parsed.String()
}
