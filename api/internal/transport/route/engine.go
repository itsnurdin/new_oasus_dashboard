package route

import (
	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

// headerForwardedFor is the one client-address header read; the web BFF sets it.
const headerForwardedFor = "X-Forwarded-For"

// EngineOptions configures every Gin engine the same way, so handler tests run on the production routing rules.
func EngineOptions() []gin.OptionFunc {
	return []gin.OptionFunc{func(engine *gin.Engine) {
		// No trailing-slash redirect: /api/v1/sst/ is registered exactly as the FastAPI path, and a wrong method answers
		// 405, not 404.
		engine.RedirectTrailingSlash = false
		engine.RedirectFixedPath = false
		engine.HandleMethodNotAllowed = true
		engine.RemoteIPHeaders = []string{headerForwardedFor}

		// These fallbacks render a problem only when middleware.ErrorHandler is in the chain.
		engine.NoRoute(func(c *gin.Context) {
			_ = c.Error(apperror.NotFound("No route matches this path."))
		})

		engine.NoMethod(func(c *gin.Context) {
			_ = c.Error(apperror.MethodNotAllowed("This method is not allowed on this path."))
		})
	}}
}
