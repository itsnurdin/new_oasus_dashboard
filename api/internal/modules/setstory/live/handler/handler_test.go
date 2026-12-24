package handler

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

const target = "/api/v2/sst/live-status"

// fakeRepository stands in for the views; err is returned by the first call so each error status can be reached.
type fakeRepository struct {
	installed bool
	serving   bool
	days      []service.DayRow
	horizon   *string
	err       error
	zone      string
}

func (f *fakeRepository) Installed(_ context.Context, zoneName string) (bool, error) {
	f.zone = zoneName

	return f.installed, f.err
}

func (f *fakeRepository) ServingEnabled(context.Context, string) (bool, error) { return f.serving, nil }

func (f *fakeRepository) Days(context.Context, string) ([]service.DayRow, error) { return f.days, nil }

func (f *fakeRepository) Horizon(context.Context, string) (*string, error) { return f.horizon, nil }

func router(t *testing.T, repository *fakeRepository) *gin.Engine {
	t.Helper()

	asOf := time.Date(2026, 12, 15, 2, 6, 0, 0, time.UTC)
	engine, group := handlertest.NewRouterV2(t)
	New(service.New(repository, func() time.Time { return asOf })).RegisterRoutes(group)

	return engine
}

func TestLiveStatusWritesTheV2Body(t *testing.T) {
	t.Parallel()

	finished := time.Date(2026, 12, 15, 2, 5, 31, 0, time.UTC)
	cut := time.Date(2026, 12, 15, 2, 5, 0, 0, time.UTC)
	repository := &fakeRepository{installed: true, serving: true, days: []service.DayRow{{
		TradingDay: "2026-12-15", RunStatus: "loading", RowsServed: 14, RowsProvisional: 14, RowsWithdrawn: 1,
		LastCycleFinishedAt: &finished, LastCutUTC: &cut, Outcome: new("degraded"),
		Charts: new(`{"fxeth": {"state": "down", "reason": "circuit_open", "last_bar_utc": "2026-12-15T01:51:00Z"},
			"peth": {"state": "ok", "sr_added_below": 9, "sr_added_above": 0}}`),
		Alerts: new(`["ALERT fxeth: feed start -> down (circuit_open)"]`),
	}}}

	result := handlertest.Get(t, router(t, repository), target)

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "application/json", result.ContentType)

	unknown := func(chart, pair string) string {
		return `{"chart":"` + chart + `","pair":"` + pair +
			`","state":"unknown","reason":null,"last_bar_et":null,"sr_added_below":null,"sr_added_above":null}`
	}

	assert.JSONEq(t, `{"data":{"serving_enabled":true,"days":[{"trading_day":"2026-12-15","run_status":"loading",
		"is_final":false,"rows_served":14,"rows_provisional":14,"rows_withdrawn":1,
		"last_cycle_at_et":"2026-12-14T21:05:31-05:00","last_closed_minute_et":"2026-12-14T21:04:00-05:00",
		"coverage_complete":null,"coverage":[],"data_age_seconds":29,"outcome":"degraded",
		"charts":[{"chart":"peth","pair":"poly-ethusd","state":"ok","reason":null,"last_bar_et":null,
		"sr_added_below":9,"sr_added_above":0},`+unknown("pbtc", "poly-btcusd")+`,
		{"chart":"fxeth","pair":"fx-ethusd","state":"down","reason":"circuit_open","last_bar_et":"2026-12-14T20:51:00-05:00",
		"sr_added_below":null,"sr_added_above":null},
		`+unknown("fxbtc", "fx-btcusd")+`,`+unknown("aeth", "amarket-ethusd")+`,`+unknown("abtc", "amarket-btcusd")+`],
		"alerts":["ALERT fxeth: feed start -> down (circuit_open)"]}]},
		"meta":{"total":1,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 1"}}`, string(result.Body))
}

func TestServingOffIs200WithNoDay(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: true, serving: false, days: []service.DayRow{{TradingDay: "2026-12-15"}}}

	result := handlertest.Get(t, router(t, repository), target)

	require.Equal(t, http.StatusOK, result.Status)
	assert.JSONEq(t, `{"data":{"serving_enabled":false,"days":[]},"meta":{"total":0,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 1"}}`,
		string(result.Body))
}

func TestMissingViewsAre503(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &fakeRepository{installed: false}), target)

	assert.Equal(t, http.StatusServiceUnavailable, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "unavailable", problem.Slug())
	assert.Equal(t, service.DetailNotInstalled, problem.Detail)
}

func TestADatabaseOutageIs503WithoutTheCause(t *testing.T) {
	t.Parallel()

	cause := postgres.ReadError(&pgconn.ConnectError{})

	result := handlertest.Get(t, router(t, &fakeRepository{err: cause}), target)

	assert.Equal(t, http.StatusServiceUnavailable, result.Status)
	assert.Equal(t, "unavailable", handlertest.DecodeProblem(t, result).Slug())
}

func TestAnUnexpectedFailureIs500WithoutTheCause(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &fakeRepository{err: errors.New("secret detail")}), target)

	assert.Equal(t, http.StatusInternalServerError, result.Status)
	assert.NotContains(t, string(result.Body), "secret detail")
	handlertest.DecodeProblem(t, result)
}

func TestMalformedStoredJSONIs500(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: true, serving: true, days: []service.DayRow{{
		TradingDay: "2026-12-15", RunStatus: "loading", Charts: new(`[`),
	}}}

	result := handlertest.Get(t, router(t, repository), target)

	assert.Equal(t, http.StatusInternalServerError, result.Status)
	assert.NotContains(t, string(result.Body), "charts")
}

func TestADeadlineIs504(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &fakeRepository{err: context.DeadlineExceeded}), target)

	assert.Equal(t, http.StatusGatewayTimeout, result.Status)
}

func TestTheZoneParameterReachesTheReadAndTheAnswer(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: true}

	result := handlertest.Get(t, router(t, repository), target+"?zone=Zone%203")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "Zone 3", repository.zone)
	assert.JSONEq(t, `{"data":{"serving_enabled":false,"days":[]},
		"meta":{"total":0,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 3"}}`, string(result.Body))
}

func TestAnUnknownZoneIs422(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &fakeRepository{installed: true, serving: true}), target+"?zone=Zone%204")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.Contains(t, string(result.Body), "zone")
}
