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

const pipelineTarget = "/api/v2/pipeline/live-status"

func pipelineRouter(t *testing.T, repository *fakeRepository) *gin.Engine {
	t.Helper()

	asOf := time.Date(2026, 12, 15, 2, 6, 0, 0, time.UTC)
	engine, group := handlertest.NewRouterV2(t)
	NewPipeline(service.New(repository, func() time.Time { return asOf })).RegisterRoutes(group)

	return engine
}

func TestPipelineLiveStatusWritesTheV2BodyWithTheHorizon(t *testing.T) {
	t.Parallel()

	finished := time.Date(2026, 12, 15, 2, 5, 31, 0, time.UTC)
	cut := time.Date(2026, 12, 15, 2, 5, 0, 0, time.UTC)
	repository := &fakeRepository{installed: true, serving: true, horizon: new("2026-11-30"), days: []service.DayRow{{
		TradingDay: "2026-12-15", RunStatus: "loading", RowsServed: 9, RowsProvisional: 9, RowsWithdrawn: 2,
		LastCycleFinishedAt: &finished, LastCutUTC: &cut, Outcome: new("ok"),
		Alerts: new(`["ALERT fxeth: feed start -> down (circuit_open)"]`),
	}}}

	result := handlertest.Get(t, pipelineRouter(t, repository), pipelineTarget)

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "application/json", result.ContentType)

	unknown := func(chart, pair string) string {
		return `{"chart":"` + chart + `","pair":"` + pair +
			`","state":"unknown","reason":null,"last_bar_et":null,"sr_added_below":null,"sr_added_above":null}`
	}

	assert.JSONEq(t, `{"data":{"serving_enabled":true,"horizon_td":"2026-11-30","days":[{"trading_day":"2026-12-15",
		"run_status":"loading","is_final":false,"rows_served":9,"rows_provisional":9,"rows_withdrawn":2,
		"last_cycle_at_et":"2026-12-14T21:05:31-05:00","last_closed_minute_et":"2026-12-14T21:04:00-05:00",
		"coverage_complete":null,"coverage":[],"data_age_seconds":29,"outcome":"ok",
		"charts":[`+unknown("peth", "poly-ethusd")+`,`+unknown("pbtc", "poly-btcusd")+`,`+unknown("fxeth", "fx-ethusd")+`,
		`+unknown("fxbtc", "fx-btcusd")+`,`+unknown("aeth", "amarket-ethusd")+`,`+unknown("abtc", "amarket-btcusd")+`],
		"alerts":["ALERT fxeth: feed start -> down (circuit_open)"]}]},
		"meta":{"total":1,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 1"}}`, string(result.Body))
}

func TestPipelineServingOffIs200WithNoDayAndNoHorizon(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{
		installed: true, serving: false, horizon: new("2026-11-30"), days: []service.DayRow{{TradingDay: "2026-12-15"}},
	}

	result := handlertest.Get(t, pipelineRouter(t, repository), pipelineTarget)

	require.Equal(t, http.StatusOK, result.Status)
	assert.JSONEq(t, `{"data":{"serving_enabled":false,"horizon_td":null,"days":[]},
		"meta":{"total":0,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 1"}}`, string(result.Body))
}

func TestPipelineMissingViewsAre503(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, pipelineRouter(t, &fakeRepository{installed: false}), pipelineTarget)

	assert.Equal(t, http.StatusServiceUnavailable, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "unavailable", problem.Slug())
	assert.Equal(t, service.DetailNotInstalled, problem.Detail)
}

func TestPipelineErrorStatuses(t *testing.T) {
	t.Parallel()

	for name, test := range map[string]struct {
		err    error
		status int
	}{
		"outage":     {postgres.ReadError(&pgconn.ConnectError{}), http.StatusServiceUnavailable},
		"unexpected": {errors.New("secret detail"), http.StatusInternalServerError},
		"deadline":   {context.DeadlineExceeded, http.StatusGatewayTimeout},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()

			result := handlertest.Get(t, pipelineRouter(t, &fakeRepository{err: test.err}), pipelineTarget)

			assert.Equal(t, test.status, result.Status)
			assert.NotContains(t, string(result.Body), "secret detail")
		})
	}
}

func TestPipelineTheZoneParameterReachesTheReadAndTheAnswer(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: true, serving: true, horizon: new("2026-11-30")}

	result := handlertest.Get(t, pipelineRouter(t, repository), pipelineTarget+"?zone=Zone%202")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "Zone 2", repository.zone)
	assert.JSONEq(t, `{"data":{"serving_enabled":true,"horizon_td":"2026-11-30","days":[]},
		"meta":{"total":0,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 2"}}`, string(result.Body))

	unknown := handlertest.Get(t, pipelineRouter(t, repository), pipelineTarget+"?zone=Zone%204")
	assert.Equal(t, http.StatusUnprocessableEntity, unknown.Status)
}
