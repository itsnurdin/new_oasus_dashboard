package middleware

import (
	"github.com/gin-gonic/gin"
)

const (
	headerCacheControl = "Cache-Control"
	cacheControlNone   = "no-store"
)

// CacheControl defaults every response to no-store before the handler runs, so a route that wants caching can replace it (HTTP-13).
func CacheControl() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header(headerCacheControl, cacheControlNone)

		c.Next()
	}
}
