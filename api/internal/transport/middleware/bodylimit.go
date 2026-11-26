package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

// messageBodyTooLarge is the one rejection detail for the Content-Length fast path and the streaming limit.
const messageBodyTooLarge = "The request body is too large."

// BodyLimit rejects a declared Content-Length above maxBytes unread and cuts a chunked body off with http.MaxBytesReader, both as the same 413.
func BodyLimit(maxBytes int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.ContentLength > maxBytes {
			abort(c, apperror.PayloadTooLarge(messageBodyTooLarge))

			return
		}

		if c.Request.Body != nil {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBytes)
		}

		c.Next()
	}
}
