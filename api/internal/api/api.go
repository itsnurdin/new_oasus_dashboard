// Package api assembles the HTTP surface: the root info route, the probes, /api/v1, /api/v2 and the development OpenAPI document.
package api

import (
	"fmt"
	"log/slog"
	"net/http"
	"slices"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/middleware"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

// maxRequestBytes bounds every request body; the API serves GETs only, so 1 MiB is generous.
const maxRequestBytes = 1 << 20

// Store is one backing store /ready pings, named so a failed ping says which one.
type Store struct {
	Name     string
	Resource storage.Resource
}

// Deps is what cmd/server reads from the environment; anything that builds a module belongs to wiring.
type Deps struct {
	Logger *slog.Logger
	// Clock times each request in the access log; nil reads the wall clock.
	Clock clock.Clock
	// Stores is read only by the /ready handler.
	Stores               []Store
	RelaxSecurityHeaders bool
	ServeAPIDocs         bool
	TrustedProxies       []string
	// GlobalPerMinute is the per-address tier on every request; zero turns it off.
	GlobalPerMinute int
	// Rates is the process's one rate guard; a nil guard disables every tier.
	Rates *middleware.RateGuard
}

// Module is one mountable module: New registers and documents it in one pass.
type Module interface {
	RegisterRoutes(group *gin.RouterGroup)
	DescribeRoutes(reflector *openapi31.Reflector) error
}

// Routes is the built module graph internal/wiring supplies; this package constructs none of it. Mountable modules
// mount under /api/v1, MountableV2 modules under /api/v2; a module appears in exactly one list.
type Routes struct {
	Mountable   []Module
	MountableV2 []Module
}

// New builds the engine and mounts every route without touching process-wide state; cmd/server sets Gin's mode and
// the validator.
func New(deps Deps, routes Routes) (*gin.Engine, error) {
	engine := gin.New(route.EngineOptions()...)

	if err := engine.SetTrustedProxies(deps.TrustedProxies); err != nil {
		return nil, fmt.Errorf("setting trusted proxies: %w", err)
	}

	for _, step := range globalMiddleware(deps) {
		engine.Use(step.handle)
	}

	registerRootRoute(engine)
	registerSystemRoutes(engine, deps)

	v1 := engine.Group(route.APIPrefix)
	for _, mounted := range routes.Mountable {
		mounted.RegisterRoutes(v1)
	}

	v2 := engine.Group(route.APIPrefixV2)
	for _, mounted := range routes.MountableV2 {
		mounted.RegisterRoutes(v2)
	}

	if err := registerOpenAPIRoutes(engine, deps.ServeAPIDocs, routes.all()); err != nil {
		return nil, fmt.Errorf("registering docs routes: %w", err)
	}

	return engine, nil
}

// all lists every module, v1 first, in the order the OpenAPI document describes them.
func (r Routes) all() []Module {
	return slices.Concat(r.Mountable, r.MountableV2)
}

// Handler is what cmd/server serves: the engine behind the gzhttp compression wrapper.
func Handler(engine *gin.Engine) (http.Handler, error) {
	return middleware.Compress(engine.Handler())
}

type namedMiddleware struct {
	name   string
	handle gin.HandlerFunc
}

// globalMiddleware returns the global chain, in the mars order that TestGlobalMiddlewareOrderIsPinned pins. CORS is
// absent on purpose: the browser only calls the web BFF on the same origin, never this API.
func globalMiddleware(deps Deps) []namedMiddleware {
	return []namedMiddleware{
		{"requestid", middleware.RequestID()},
		{"clientip", middleware.ClientIP()},
		{"logging", middleware.RequestLogger(deps.Logger, deps.Clock)},
		{"recovery", middleware.Recovery(deps.Logger)},
		{"errorhandler", middleware.ErrorHandler(deps.Logger)},
		{"securityheaders", middleware.SecurityHeaders(deps.RelaxSecurityHeaders)},
		{"cachecontrol", middleware.CacheControl()},
		{"bodylimit", middleware.BodyLimit(maxRequestBytes)},
		{"ratelimit", deps.Rates.Limit(middleware.Policy{Name: "global", PerMinute: deps.GlobalPerMinute})},
	}
}
