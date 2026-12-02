//go:build integration

package wiring

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

func candlesEngine(t *testing.T, database *gorm.DB) http.Handler {
	t.Helper()

	require.NoError(t, RegisterValidators())

	engine, err := api.New(api.Deps{Logger: slog.New(slog.DiscardHandler)}, New(Config{Database: database}).Routes)
	require.NoError(t, err)

	return engine
}

func getBody(t *testing.T, handler http.Handler, target string) (int, string, string) {
	t.Helper()

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil))

	return recorder.Code, recorder.Header().Get("Content-Type"), recorder.Body.String()
}

// TestCandlesRouteAgainstARealTable walks the four statuses of GET /api/v2/pairs/{chart}/candles on a throwaway
// database: 503 before the table exists, then 200 (with data and empty), 404 and 422.
func TestCandlesRouteAgainstARealTable(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "candles_route_it")
	handler := candlesEngine(t, database)
	target := "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&tf=15"

	status, contentType, body := getBody(t, handler, target)
	assert.Equal(t, http.StatusServiceUnavailable, status, "table candles_m1 missing")
	assert.Equal(t, "application/problem+json", contentType)
	assert.Contains(t, body, `"detail":"price feed not loaded"`)

	require.NoError(t, database.Exec(`CREATE TABLE candles_m1 (chart text NOT NULL, ts timestamptz NOT NULL, open numeric NOT NULL,
		high numeric NOT NULL, low numeric NOT NULL, close numeric NOT NULL, volume numeric NULL, source text, PRIMARY KEY (chart, ts))`).Error)
	require.NoError(t, database.Exec(`INSERT INTO candles_m1 (chart, ts, open, high, low, close, volume) VALUES
		('peth', '2026-09-07T21:00:00Z', 2420.6, 2430, 2410, 2425.77, 12.5),
		('peth', '2026-09-07T21:01:00Z', 2425.77, 2428, 2420, 2421, NULL)`).Error)

	status, contentType, body = getBody(t, handler, target)
	require.Equal(t, http.StatusOK, status, body)
	assert.Equal(t, "application/json", contentType)
	assert.JSONEq(t, `{"data":[{"time":"2026-09-07 17:00:00","open":2420.6,"high":2430,"low":2410,"close":2421,"volume":12.5,"spread":null}],
		"meta":{"chart":"peth","tf":15,"from":"2026-09-08","to":"2026-09-08","total":1,
		"first":"2026-09-07 17:00:00","last":"2026-09-07 17:01:00"}}`, body)

	status, _, body = getBody(t, handler, "/api/v2/pairs/aeth/candles?from=2026-09-08&to=2026-09-08")
	require.Equal(t, http.StatusOK, status, "a chart with no stored minute")
	assert.JSONEq(t, `{"data":[],"meta":{"chart":"aeth","tf":15,"from":"2026-09-08","to":"2026-09-08","total":0,"first":null,"last":null}}`, body)

	status, _, _ = getBody(t, handler, "/api/v2/pairs/ethusd/candles?from=2026-09-08&to=2026-09-08")
	assert.Equal(t, http.StatusNotFound, status)

	status, _, body = getBody(t, handler, "/api/v2/pairs/peth/candles?from=2026-09-01&to=2026-10-02")
	assert.Equal(t, http.StatusUnprocessableEntity, status)
	assert.Contains(t, body, `"parameter":"to"`)

	status, _, body = getBody(t, handler, "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&tf=7")
	assert.Equal(t, http.StatusUnprocessableEntity, status)
	assert.Contains(t, body, `"parameter":"tf"`)
}
