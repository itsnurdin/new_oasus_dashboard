package middleware

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/requestid"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

func init() { gin.SetMode(gin.TestMode) }

type syncBuffer struct {
	mu     sync.Mutex
	buffer bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buffer.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buffer.String()
}

func newLogger() (*slog.Logger, *syncBuffer) {
	buffer := &syncBuffer{}

	return slog.New(LogHandler(slog.NewJSONHandler(buffer, &slog.HandlerOptions{Level: slog.LevelDebug}))), buffer
}

// stack is the production chain without the rate limit, in the production order.
func stack(logger *slog.Logger, handle gin.HandlerFunc) *gin.Engine {
	engine := gin.New()
	engine.Use(RequestID(), ClientIP(), RequestLogger(logger, nil), Recovery(logger), ErrorHandler(logger),
		SecurityHeaders(false), CacheControl(), BodyLimit(16))
	engine.GET("/probe", handle)
	engine.POST("/probe", handle)

	return engine
}

func get(t *testing.T, handler http.Handler, target string, header map[string]string) *httptest.ResponseRecorder {
	t.Helper()

	request := httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil)
	for name, value := range header {
		request.Header.Set(name, value)
	}

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)

	return recorder
}

func decodeProblem(t *testing.T, recorder *httptest.ResponseRecorder) response.Problem {
	t.Helper()

	assert.Equal(t, response.ContentTypeProblem, recorder.Header().Get("Content-Type"))

	var problem response.Problem
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &problem))

	return problem
}

func TestErrorHandlerRendersAppErrors(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name   string
		err    error
		status int
		slug   string
	}{
		{"when the error is a validation problem, answers 422", apperror.Validation("bad", apperror.Param("date_filter", "is invalid")), 422, "validation-error"},
		{"when the error is plain, answers 500 without the cause", errors.New("secret dsn detail"), 500, "internal-error"},
		{"when the deadline passed, answers 504", fmt.Errorf("query: %w", context.DeadlineExceeded), 504, "timeout"},
		{"when the store is down, answers 503", apperror.Unavailable("down", errors.New("dial")), 503, "unavailable"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			logger, _ := newLogger()
			recorder := get(t, stack(logger, func(c *gin.Context) { _ = c.Error(test.err) }), "/probe", nil)

			assert.Equal(t, test.status, recorder.Code)
			problem := decodeProblem(t, recorder)
			assert.Equal(t, apperror.TypeBase+test.slug, problem.Type)
			assert.NotContains(t, recorder.Body.String(), "secret dsn detail")
			assert.True(t, strings.HasPrefix(problem.Instance, "urn:uuid:"))
		})
	}
}

func TestRecoveryAnswersAProblemAndTheAccessLogStillRecordsIt(t *testing.T) {
	t.Parallel()

	logger, buffer := newLogger()
	recorder := get(t, stack(logger, func(*gin.Context) { panic("boom") }), "/probe", nil)

	assert.Equal(t, http.StatusInternalServerError, recorder.Code)
	decodeProblem(t, recorder)
	assert.Contains(t, buffer.String(), `"msg":"panic recovered"`)
	assert.Contains(t, buffer.String(), `"msg":"http request"`)
}

func TestRequestIDHonorsOnlyAUUID(t *testing.T) {
	t.Parallel()

	logger, _ := newLogger()
	engine := stack(logger, func(c *gin.Context) { c.String(http.StatusOK, requestid.From(c.Request.Context())) })

	inbound := "0199a7a4-8f6e-7c3b-9d2a-1b2c3d4e5f60"
	recorder := get(t, engine, "/probe", map[string]string{requestid.Header: inbound})
	assert.Equal(t, inbound, recorder.Header().Get(requestid.Header))
	assert.Equal(t, inbound, recorder.Body.String())

	forged := get(t, engine, "/probe", map[string]string{requestid.Header: "bad\nid"})
	assert.NotEqual(t, "bad\nid", forged.Header().Get(requestid.Header))
	assert.Len(t, forged.Header().Get(requestid.Header), 36)
}

func TestSecurityAndCacheHeaders(t *testing.T) {
	t.Parallel()

	logger, _ := newLogger()
	recorder := get(t, stack(logger, func(c *gin.Context) { c.Status(http.StatusOK) }), "/probe", nil)

	assert.Equal(t, "nosniff", recorder.Header().Get("X-Content-Type-Options"))
	assert.Equal(t, "DENY", recorder.Header().Get("X-Frame-Options"))
	assert.NotEmpty(t, recorder.Header().Get("Strict-Transport-Security"))
	assert.Equal(t, "no-store", recorder.Header().Get("Cache-Control"))
}

func TestBodyLimitAnswers413(t *testing.T) {
	t.Parallel()

	logger, _ := newLogger()
	engine := stack(logger, func(c *gin.Context) { c.Status(http.StatusOK) })

	request := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/probe", strings.NewReader(strings.Repeat("x", 64)))
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, request)

	assert.Equal(t, http.StatusRequestEntityTooLarge, recorder.Code)
}

func TestRateLimitAnswers429AfterTheTier(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, 9, 8, 2, 55, 0, 0, time.UTC)
	logger, _ := newLogger()
	guard := NewRateGuard(NewMemoryLimiter(func() time.Time { return now }), logger)

	engine := gin.New()
	engine.Use(RequestID(), ErrorHandler(logger), guard.Limit(Policy{Name: "global", PerMinute: 2}))
	engine.GET("/api/v1/sst/", func(c *gin.Context) { c.Status(http.StatusOK) })
	engine.GET("/health", func(c *gin.Context) { c.Status(http.StatusOK) })

	assert.Equal(t, http.StatusOK, get(t, engine, "/api/v1/sst/", nil).Code)
	assert.Equal(t, http.StatusOK, get(t, engine, "/api/v1/sst/", nil).Code)

	spent := get(t, engine, "/api/v1/sst/", nil)
	assert.Equal(t, http.StatusTooManyRequests, spent.Code)
	assert.Equal(t, "60", spent.Header().Get("Retry-After"))

	assert.Equal(t, http.StatusOK, get(t, engine, "/health", nil).Code, "probes are exempt")
}

func TestMemoryLimiterOpensANewWindow(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, 9, 8, 2, 55, 0, 0, time.UTC)
	limiter := NewMemoryLimiter(func() time.Time { return now })

	first, err := limiter.Allow(t.Context(), "k", 1)
	require.NoError(t, err)
	assert.True(t, first.Allowed)

	second, _ := limiter.Allow(t.Context(), "k", 1)
	assert.False(t, second.Allowed)

	now = now.Add(time.Minute)

	third, _ := limiter.Allow(t.Context(), "k", 1)
	assert.True(t, third.Allowed)
}

func TestDisabledTierPassesEverything(t *testing.T) {
	t.Parallel()

	var guard *RateGuard

	engine := gin.New()
	engine.Use(guard.Limit(Policy{Name: "global", PerMinute: 1}))
	engine.GET("/x", func(c *gin.Context) { c.Status(http.StatusOK) })

	for range 3 {
		assert.Equal(t, http.StatusOK, get(t, engine, "/x", nil).Code)
	}
}

func TestCompressGzipsJSON(t *testing.T) {
	t.Parallel()

	handler, err := Compress(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"data":"` + strings.Repeat("a", 4096) + `"}`))
	}))
	require.NoError(t, err)

	recorder := get(t, handler, "/", map[string]string{"Accept-Encoding": "gzip"})
	assert.Equal(t, "gzip", recorder.Header().Get("Content-Encoding"))

	reader, err := gzip.NewReader(recorder.Body)
	require.NoError(t, err)

	body, err := io.ReadAll(reader)
	require.NoError(t, err)
	assert.Contains(t, string(body), `{"data":"aaa`)
}
