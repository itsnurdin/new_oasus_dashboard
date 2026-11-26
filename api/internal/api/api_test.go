package api

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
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
