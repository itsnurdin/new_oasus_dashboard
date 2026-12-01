// Package handlertest builds the router, requests and response decoding a handler package's tests share. It is
// imported only from _test.go files.
package handlertest

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/middleware"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

// setup puts gin in test mode and registers the validator once per test binary.
var setup = sync.OnceValue(func() error {
	gin.SetMode(gin.TestMode)

	return validation.Register()
})

// NewRouter returns an engine running the production RequestID and ErrorHandler middleware, and its route.APIPrefix group.
func NewRouter(tb testing.TB) (*gin.Engine, *gin.RouterGroup) {
	tb.Helper()

	return newRouter(tb, route.APIPrefix)
}

// NewRouterV2 is NewRouter with the route.APIPrefixV2 group, for the v2 modules.
func NewRouterV2(tb testing.TB) (*gin.Engine, *gin.RouterGroup) {
	tb.Helper()

	return newRouter(tb, route.APIPrefixV2)
}

func newRouter(tb testing.TB, prefix string) (*gin.Engine, *gin.RouterGroup) {
	tb.Helper()

	if err := setup(); err != nil {
		tb.Fatal(err)
	}

	engine := gin.New(route.EngineOptions()...)
	engine.Use(middleware.RequestID(), middleware.ErrorHandler(slog.New(slog.DiscardHandler)))

	return engine, engine.Group(prefix)
}

// Result is one recorded response.
type Result struct {
	Status      int
	ContentType string
	Body        []byte
}

// Get sends GET target to handler and records the answer.
func Get(tb testing.TB, handler http.Handler, target string) Result {
	tb.Helper()

	request := httptest.NewRequestWithContext(tb.Context(), http.MethodGet, target, nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	return Result{Status: recorder.Code, ContentType: recorder.Header().Get("Content-Type"), Body: recorder.Body.Bytes()}
}

// Decode decodes a success body as T.
func Decode[T any](tb testing.TB, result Result) T {
	tb.Helper()

	var decoded T
	require.NoError(tb, json.Unmarshal(result.Body, &decoded))

	return decoded
}

// Problem is a decoded RFC 9457 body.
type Problem struct {
	Type   string                      `json:"type"`
	Title  string                      `json:"title"`
	Status int                         `json:"status"`
	Detail string                      `json:"detail"`
	Errors []response.ProblemViolation `json:"errors"`
}

// Slug returns the problem slug, the type with apperror.TypeBase removed.
func (p Problem) Slug() string { return strings.TrimPrefix(p.Type, apperror.TypeBase) }

// HasParameter reports whether an errors item names the query or path parameter name.
func (p Problem) HasParameter(name string) bool {
	for _, item := range p.Errors {
		if item.Parameter == name {
			return true
		}
	}

	return false
}

// DecodeProblem asserts the problem media type and decodes the body.
func DecodeProblem(tb testing.TB, result Result) Problem {
	tb.Helper()

	require.Equal(tb, response.ContentTypeProblem, result.ContentType)

	return Decode[Problem](tb, result)
}
