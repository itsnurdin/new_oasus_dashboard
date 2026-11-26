package middleware

import (
	"context"

	"github.com/gin-gonic/gin"
)

type clientIPContextKey struct{}

// ClientIP stamps the caller's IP address on the request's context, where a service holding only a context can read it.
func ClientIP() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Request = c.Request.WithContext(WithClientIP(c.Request.Context(), c.ClientIP()))

		c.Next()
	}
}

// WithClientIP returns ctx carrying the IP address the request arrived from.
func WithClientIP(ctx context.Context, ip string) context.Context {
	return context.WithValue(ctx, clientIPContextKey{}, ip)
}

// ClientIPFromContext returns the IP WithClientIP stamped on ctx, or the empty string when no middleware stamped one.
func ClientIPFromContext(ctx context.Context) string {
	ip, ok := ctx.Value(clientIPContextKey{}).(string)
	if !ok {
		return ""
	}

	return ip
}
