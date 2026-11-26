package middleware

import (
	"log/slog"
	"net/http"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
)

// maxLoggedQueryLength caps the query string a log record carries. The server accepts
// a request line up to maxHeaderBytes, so an unbounded copy would let one caller turn a
// single request into a log line hundreds of kilobytes wide.
const maxLoggedQueryLength = 256

// RequestLogger logs one structured line per HTTP request using the given slog.Logger and times it with now; a nil now reads the wall clock.
func RequestLogger(logger *slog.Logger, now clock.Clock) gin.HandlerFunc {
	now = clock.OrReal(now)

	return func(c *gin.Context) {
		start := now()
		path := c.Request.URL.Path
		query := c.Request.URL.RawQuery

		defer func() {
			if isProbePath(path) {
				return
			}

			status := c.Writer.Status()
			level := levelForStatus(status)

			// A dead connection never gets a status written, so grading on status alone
			// would file it as a 200. Gin records it with c.Error instead, which is why an
			// attached error escalates the level even when the status looks fine.
			lastError := c.Errors.Last()
			if lastError != nil {
				level = max(level, slog.LevelWarn)
			}

			// Checked before the attrs are built, because c.ClientIP parses headers and
			// every attr boxes a value — work that a raised level would throw away.
			if !logger.Enabled(c.Request.Context(), level) {
				return
			}

			attrs := []slog.Attr{
				slog.String("method", c.Request.Method),
				slog.String("path", path),
				slog.String("query", truncateQuery(query)),
				slog.Int("status", status),
				slog.Float64("duration_ms", millis(now().Sub(start))),
				slog.String("client_ip", c.ClientIP()),
				slog.Int("body_size", c.Writer.Size()),
			}

			if lastError != nil {
				attrs = append(attrs, slog.String("error", lastError.Error()))
			}

			logger.LogAttrs(c.Request.Context(), level, "http request", attrs...)
		}()

		c.Next()
	}
}

// levelForStatus grades the access log line every request gets, regardless of whether
// it succeeded. Contrast with errorhandler.go's failureLevel, which decides whether a
// SEPARATE "request failed" line is worth emitting at all — the two intentionally
// disagree on most 4xx statuses (graded Warn here, not worth a failure line there)
// because the access log already covers them.
func levelForStatus(status int) slog.Level {
	switch {
	case status >= http.StatusInternalServerError:
		return slog.LevelError
	case status >= http.StatusBadRequest:
		return slog.LevelWarn
	default:
		return slog.LevelInfo
	}
}

func millis(d time.Duration) float64 {
	return float64(d) / float64(time.Millisecond)
}

// truncateQuery cuts on a rune boundary so a multi-byte character is never split into
// the invalid UTF-8 the handler would then have to escape.
func truncateQuery(query string) string {
	if len(query) <= maxLoggedQueryLength {
		return query
	}

	cut := maxLoggedQueryLength
	for cut > 0 && !utf8.RuneStart(query[cut]) {
		cut--
	}

	return query[:cut] + "…"
}
