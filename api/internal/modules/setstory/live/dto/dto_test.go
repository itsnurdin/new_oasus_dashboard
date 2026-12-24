package dto

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

func eastern(t *testing.T, value string) time.Time {
	t.Helper()

	location, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)

	parsed, err := time.Parse(time.RFC3339, value)
	require.NoError(t, err)

	return parsed.In(location)
}

func TestAFinalDayMapsCoverageAndKeepsEveryListAnArray(t *testing.T) {
	t.Parallel()

	finished := eastern(t, "2026-12-14T21:05:31-05:00")
	status := service.Status{Zone: "Zone 2", ServingEnabled: true, AsOf: eastern(t, "2026-12-14T21:06:00-05:00"), Days: []service.Day{{
		TradingDay: "2026-12-14", RunStatus: "complete", IsFinal: true, RowsServed: 40,
		LastCycleAt: &finished, CoverageComplete: new(true), DataAgeSeconds: new(int64(29)),
		Coverage: []service.Coverage{{Chart: "peth", State: "ok"}},
		Charts: []service.ChartState{
			{Chart: "peth", Pair: "poly-ethusd", State: "ok", SRAddedBelow: new(int64(9)), SRAddedAbove: new(int64(0))},
		},
	}}}

	body, err := json.Marshal(ToStatusResponse(status))
	require.NoError(t, err)

	assert.JSONEq(t, `{"data":{"serving_enabled":true,"days":[{"trading_day":"2026-12-14","run_status":"complete",
		"is_final":true,"rows_served":40,"rows_provisional":0,"rows_withdrawn":0,
		"last_cycle_at_et":"2026-12-14T21:05:31-05:00","last_closed_minute_et":null,"coverage_complete":true,
		"coverage":[{"chart":"peth","state":"ok"}],"data_age_seconds":29,"outcome":null,
		"charts":[{"chart":"peth","pair":"poly-ethusd","state":"ok","reason":null,"last_bar_et":null,
		"sr_added_below":9,"sr_added_above":0}],"alerts":[]}]},
		"meta":{"total":1,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 2"}}`, string(body))
}

func TestNoDayIsAnEmptyArray(t *testing.T) {
	t.Parallel()

	body, err := json.Marshal(ToStatusResponse(service.Status{Zone: "Zone 2", AsOf: eastern(t, "2026-12-14T21:06:00-05:00")}))
	require.NoError(t, err)
	assert.JSONEq(t, `{"data":{"serving_enabled":false,"days":[]},"meta":{"total":0,"as_of_et":"2026-12-14T21:06:00-05:00","zone":"Zone 2"}}`, string(body))
}
