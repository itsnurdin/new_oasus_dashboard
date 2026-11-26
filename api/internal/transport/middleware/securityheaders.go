package middleware

import (
	"github.com/gin-gonic/gin"
)

const (
	hstsValue                 = "max-age=63072000; includeSubDomains; preload"
	contentSecurityPolicy     = "default-src 'none'; frame-ancestors 'none'"
	permissionsPolicy         = "geolocation=(), camera=(), microphone=()"
	referrerPolicy            = "no-referrer"
	crossOriginResourcePolicy = "same-origin"
)

type headerField struct {
	name  string
	value string
}

// SecurityHeaders writes the response security headers before the handler runs so a route can override them, and skips HSTS in development.
func SecurityHeaders(relaxed bool) gin.HandlerFunc {
	fields := []headerField{
		{"X-Content-Type-Options", "nosniff"},
		{"X-Frame-Options", "DENY"},
		{"Referrer-Policy", referrerPolicy},
		{"Permissions-Policy", permissionsPolicy},
		{"Cross-Origin-Resource-Policy", crossOriginResourcePolicy},
		{"Content-Security-Policy", contentSecurityPolicy},
	}

	if !relaxed {
		fields = append(fields, headerField{"Strict-Transport-Security", hstsValue})
	}

	return func(c *gin.Context) {
		header := c.Writer.Header()

		for _, field := range fields {
			header.Set(field.name, field.value)
		}

		c.Next()
	}
}
