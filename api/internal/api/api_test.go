package api

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

func init() { gin.SetMode(gin.TestMode) }

type fakeStore struct{ err error }

func (f fakeStore) Ping(context.Context) error { return f.err }

func (fakeStore) Close() error { return nil }

func engine(t *testing.T, stores ...Store) *gin.Engine {
	t.Helper()

	built, err := New(Deps{Logger: slog.New(slog.DiscardHandler), Stores: stores}, Routes{})
	require.NoError(t, err)

	return built
}

func get(t *testing.T, handler http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil))

	return recorder
}

func TestGlobalMiddlewareOrderIsPinned(t *testing.T) {
	t.Parallel()

	names := make([]string, 0, 9)
	for _, step := range globalMiddleware(Deps{Logger: slog.New(slog.DiscardHandler)}) {
		names = append(names, step.name)
	}

	assert.Equal(t, []string{
		"requestid", "clientip", "logging", "recovery", "errorhandler", "securityheaders", "cachecontrol", "bodylimit", "ratelimit",
	}, names, "mars order: the access log wraps recovery, the error handler sits inside both")
}

func TestHealthAnswersWithoutTouchingStores(t *testing.T) {
	t.Parallel()

	recorder := get(t, engine(t, Store{Name: "postgres", Resource: fakeStore{err: errors.New("down")}}), "/health")

	assert.Equal(t, http.StatusOK, recorder.Code)
	assert.JSONEq(t, `{"data":{"status":"ok"}}`, recorder.Body.String())
}

func TestReadyPingsEveryStore(t *testing.T) {
	t.Parallel()

	ready := get(t, engine(t, Store{Name: "postgres", Resource: fakeStore{}}), "/ready")
	assert.Equal(t, http.StatusOK, ready.Code)
	assert.JSONEq(t, `{"data":{"status":"ready"}}`, ready.Body.String())

	down := get(t, engine(t, Store{Name: "postgres", Resource: fakeStore{err: errors.New("dial tcp secret-host")}}), "/ready")
	assert.Equal(t, http.StatusServiceUnavailable, down.Code)
	assert.Equal(t, response.ContentTypeProblem, down.Header().Get("Content-Type"))
	assert.NotContains(t, down.Body.String(), "secret-host")
	assert.NotContains(t, down.Body.String(), "postgres", "the failing store is named in the log only")
}

func TestRootKeepsTheV1Body(t *testing.T) {
	t.Parallel()

	recorder := get(t, engine(t), "/")
	assert.Equal(t, `{"message":"Dashboard v2 API","version":"2.0.0","docs":"/docs","health":"/health"}`, recorder.Body.String())
}

func TestUnknownRouteAndMethodAreProblems(t *testing.T) {
	t.Parallel()

	built := engine(t)

	missing := get(t, built, "/api/v1/nothing")
	assert.Equal(t, http.StatusNotFound, missing.Code)
	assert.Equal(t, response.ContentTypeProblem, missing.Header().Get("Content-Type"))

	recorder := httptest.NewRecorder()
	built.ServeHTTP(recorder, httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/health", nil))
	assert.Equal(t, http.StatusMethodNotAllowed, recorder.Code)
}

func TestOpenAPIIsServedOnlyInDevelopment(t *testing.T) {
	t.Parallel()

	assert.Equal(t, http.StatusNotFound, get(t, engine(t), "/openapi.json").Code)

	dev, err := New(Deps{Logger: slog.New(slog.DiscardHandler), ServeAPIDocs: true}, Routes{})
	require.NoError(t, err)

	served := get(t, dev, "/openapi.json")
	assert.Equal(t, http.StatusOK, served.Code)
	assert.Contains(t, served.Body.String(), `"openapi":"3.1`)
}

func TestHandlerCompresses(t *testing.T) {
	t.Parallel()

	handler, err := Handler(engine(t))
	require.NoError(t, err)

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/health", nil)
	request.Header.Set("Accept-Encoding", "gzip")

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	assert.Equal(t, http.StatusOK, recorder.Code)
}

// probeModule mounts one GET route at /probe under whichever group it is given and documents it under the matching version.
type probeModule struct{ describeV2 bool }

func (probeModule) RegisterRoutes(group *gin.RouterGroup) {
	route.Mount(group, "/probe", []route.Route{{
		Method: http.MethodGet, Path: "/ping", ID: "pingProbe", Summary: "Probe",
		Response: new(response.Body),
		Handle:   func(c *gin.Context) { response.OK(c, "pong") },
	}})
}

func (m probeModule) DescribeRoutes(reflector *openapi31.Reflector) error {
	routes := []route.Route{{
		Method: http.MethodGet, Path: "/ping", ID: "pingProbe", Summary: "Probe", Response: new(response.Body),
		Handle: func(*gin.Context) {},
	}}

	if m.describeV2 {
		return route.DescribeV2(reflector, "/probe", "Probe", "Probe routes.", routes)
	}

	return route.Describe(reflector, "/probe", "Probe", "Probe routes.", routes)
}

func TestV2ModulesMountUnderTheV2Prefixes(t *testing.T) {
	t.Parallel()

	built, err := New(Deps{Logger: slog.New(slog.DiscardHandler)}, Routes{
		Mountable:   []Module{probeModule{}},
		MountableV2: []Module{probeModule{describeV2: true}},
	})
	require.NoError(t, err)

	assert.Equal(t, http.StatusOK, get(t, built, "/api/v1/probe/ping").Code)
	assert.Equal(t, http.StatusOK, get(t, built, "/api/v2/probe/ping").Code)
	assert.Equal(t, http.StatusNotFound, get(t, built, "/api/v3/probe/ping").Code)
}

func TestV1ModulesStayOffTheV2Prefix(t *testing.T) {
	t.Parallel()

	built, err := New(Deps{Logger: slog.New(slog.DiscardHandler)}, Routes{Mountable: []Module{probeModule{}}})
	require.NoError(t, err)

	assert.Equal(t, http.StatusNotFound, get(t, built, "/api/v2/probe/ping").Code, "a v1 module is never mounted under v2")
}

func TestBuildSpecDocumentsBothVersions(t *testing.T) {
	t.Parallel()

	document, err := BuildSpec(Routes{Mountable: []Module{probeModule{}}, MountableV2: []Module{probeModule{describeV2: true}}})
	require.NoError(t, err)

	var spec struct {
		Paths map[string]json.RawMessage `json:"paths"`
	}

	require.NoError(t, json.Unmarshal(document, &spec))
	assert.Contains(t, spec.Paths, "/api/v1/probe/ping")
	assert.Contains(t, spec.Paths, "/api/v2/probe/ping")
}

func TestOpenAPIServedInDevelopmentIncludesV2Routes(t *testing.T) {
	t.Parallel()

	dev, err := New(Deps{Logger: slog.New(slog.DiscardHandler), ServeAPIDocs: true}, Routes{
		MountableV2: []Module{probeModule{describeV2: true}},
	})
	require.NoError(t, err)

	assert.Contains(t, get(t, dev, "/openapi.json").Body.String(), "/api/v2/probe/ping")
}
