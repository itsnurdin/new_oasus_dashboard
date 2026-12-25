package service

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

type fakeRepository struct {
	installed    bool
	serving      bool
	days         []DayRow
	installedErr error
	servingErr   error
	daysErr      error
	daysCalls    int
	horizon      *string
	horizonErr   error
	horizonCalls int
	zones        []string
}

func (f *fakeRepository) Installed(_ context.Context, zoneName string) (bool, error) {
	f.zones = append(f.zones, zoneName)

	return f.installed, f.installedErr
}

func (f *fakeRepository) ServingEnabled(_ context.Context, zoneName string) (bool, error) {
	f.zones = append(f.zones, zoneName)

	return f.serving, f.servingErr
}

func (f *fakeRepository) Horizon(_ context.Context, zoneName string) (*string, error) {
	f.zones = append(f.zones, zoneName)
	f.horizonCalls++

	return f.horizon, f.horizonErr
}

func (f *fakeRepository) Days(_ context.Context, zoneName string) ([]DayRow, error) {
	f.zones = append(f.zones, zoneName)
	f.daysCalls++

	return f.days, f.daysErr
}

var asOf = time.Date(2026, 12, 15, 2, 6, 0, 0, time.UTC) // 2026-12-14 21:06 ET (EST)

func fixed() time.Time { return asOf }

func instant(value string) *time.Time {
	parsed, err := time.Parse(time.RFC3339, value)
	if err != nil {
		panic(err)
	}

	return &parsed
}

func openDay() DayRow {
	return DayRow{
		TradingDay: "2026-12-15", RunStatus: "loading", IsFinalDay: false,
		RowsServed: 14, RowsProvisional: 14, RowsWithdrawn: 1,
		LastCycleFinishedAt: instant("2026-12-15T02:05:31.250Z"), LastCutUTC: instant("2026-12-15T02:05:00Z"),
		Outcome: new("degraded"),
		Charts: new(`{"peth": {"state": "ok", "reason": null, "last_bar_utc": "2026-12-15T02:04:00+00:00", "a_rows": 3, "b_rows": 2,
				"sr_added_below": 9, "sr_added_above": 0},
			"fxeth": {"state": "down", "reason": "bridge timeout", "last_bar_utc": "2026-12-15T01:51:00Z"},
			"abtc": {"state": "held_sr_edge", "reason": "SR edge 21:04 ET", "sr_added_below": -1, "sr_added_above": 2},
			"zzz": {"state": "ok"}}`),
		Alerts: new(`["` + alertFeedDown + `", "` + alertSREdge + `"]`),
	}
}

// Real worker alert forms (new_main_crypto oasus_live/__main__.py and cycle/run_a.py): the stored text already starts
// with "ALERT " and is served verbatim.
const (
	alertFeedDown = "ALERT fxeth: feed start -> down (circuit_open)"
	alertSREdge   = "ALERT peth: SR edge (D-33) at bar 0: low 1501.88 < 1570.25; 5771 edge bar(s) in the window; " +
		"chart held before 2026-12-09 17:00 ET (SR set env:allsr_ethusd_poly sha256 17d42d1b78f8)"
)

func TestNotInstalledIs503(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: false}
	_, err := New(repository, fixed).Status(t.Context(), "")

	require.Error(t, err)
	assert.Equal(t, apperror.KindUnavailable, apperror.KindOf(err))
	assert.True(t, apperror.ProblemUnavailable.Matches(err))
	assert.Contains(t, err.Error(), DetailNotInstalled)
	assert.Zero(t, repository.daysCalls)
}

func TestRepositoryErrorsPassThrough(t *testing.T) {
	t.Parallel()

	boom := errors.New("boom")

	for name, repository := range map[string]*fakeRepository{
		"installed": {installedErr: boom},
		"serving":   {installed: true, servingErr: boom},
		"days":      {installed: true, serving: true, daysErr: boom},
		"horizon":   {installed: true, serving: true, horizonErr: boom},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()

			_, err := New(repository, fixed).Status(t.Context(), "")
			assert.ErrorIs(t, err, boom)
		})
	}
}

func TestServingOffNeverListsADay(t *testing.T) {
	t.Parallel()

	repository := &fakeRepository{installed: true, serving: false, days: []DayRow{openDay()}}
	status, err := New(repository, fixed).Status(t.Context(), "")

	require.NoError(t, err)
	assert.False(t, status.ServingEnabled)
	assert.NotNil(t, status.Days)
	assert.Empty(t, status.Days, "the view hides days while serving is off; the service enforces it again")
	assert.Zero(t, repository.daysCalls)
}

func TestServingOnWithoutLiveDayIsAnEmptyList(t *testing.T) {
	t.Parallel()

	status, err := New(&fakeRepository{installed: true, serving: true}, fixed).Status(t.Context(), "")

	require.NoError(t, err)
	assert.True(t, status.ServingEnabled)
	assert.NotNil(t, status.Days)
	assert.Empty(t, status.Days)
}

func TestAnOpenDayIsMappedOnTheETClock(t *testing.T) {
	t.Parallel()

	status, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{openDay()}}, fixed).Status(t.Context(), "")
	require.NoError(t, err)

	assert.Equal(t, "America/New_York", status.AsOf.Location().String())
	assert.Equal(t, "2026-12-14T21:06:00-05:00", status.AsOf.Format(time.RFC3339))
	require.Len(t, status.Days, 1)

	day := status.Days[0]
	assert.Equal(t, "2026-12-15", day.TradingDay)
	assert.Equal(t, "loading", day.RunStatus)
	assert.False(t, day.IsFinal)
	assert.Equal(t, []int64{14, 14, 1}, []int64{day.RowsServed, day.RowsProvisional, day.RowsWithdrawn})
	assert.Equal(t, "2026-12-14T21:05:31-05:00", day.LastCycleAt.Format(time.RFC3339))
	assert.Equal(t, "2026-12-14T21:04:00-05:00", day.LastClosedMinute.Format(time.RFC3339), "cut minus one minute")
	assert.Equal(t, int64(28), *day.DataAgeSeconds, "whole seconds, floored")
	assert.Equal(t, "degraded", *day.Outcome)
	assert.Nil(t, day.CoverageComplete)
	assert.NotNil(t, day.Coverage)
	assert.Empty(t, day.Coverage)
	assert.Equal(t, []string{alertFeedDown, alertSREdge}, day.Alerts, "verbatim, no prefix added")

	require.Len(t, day.Charts, 6)

	var order []string
	for _, chart := range day.Charts {
		order = append(order, chart.Chart)
	}

	assert.Equal(t, []string{"peth", "pbtc", "fxeth", "fxbtc", "aeth", "abtc"}, order, "gsheet order; unknown keys dropped")

	assert.Equal(t, ChartState{
		Chart: "peth", Pair: "poly-ethusd", State: "ok", LastBar: day.Charts[0].LastBar,
		SRAddedBelow: new(int64(9)), SRAddedAbove: new(int64(0)),
	}, day.Charts[0], "D-44 SR extension counts passed through")
	assert.Equal(t, "2026-12-14T21:04:00-05:00", day.Charts[0].LastBar.Format(time.RFC3339))
	assert.Equal(t, ChartState{Chart: "pbtc", Pair: "poly-btcusd", State: StateUnknown}, day.Charts[1], "not reported")
	assert.Equal(t, "bridge timeout", *day.Charts[2].Reason)
	assert.Nil(t, day.Charts[2].SRAddedBelow, "a chart the worker reports no SR extension for stays null")
	assert.Nil(t, day.Charts[2].SRAddedAbove)
	assert.Equal(t, "fx-ethusd", day.Charts[2].Pair)
	assert.Equal(t, "2026-12-14T20:51:00-05:00", day.Charts[2].LastBar.Format(time.RFC3339))
	assert.Equal(t, ChartState{
		Chart: "abtc", Pair: "amarket-btcusd", State: "held_sr_edge", Reason: new("SR edge 21:04 ET"),
		SRAddedAbove: new(int64(2)),
	}, day.Charts[5], "a negative SR count is no count")
}

func TestAFinalDayCarriesItsCoverage(t *testing.T) {
	t.Parallel()

	row := openDay()
	row.TradingDay, row.RunStatus, row.IsFinalDay, row.RowsProvisional = "2026-12-14", "complete", true, 0
	row.CoverageComplete = new(false)
	row.Coverage = new(`{"peth": "ok", "pbtc": {"state": "ok", "last_bar_utc": "2026-12-14T21:59:00Z"}, "fxeth": "incomplete",
		"fxbtc": {"last_bar_utc": null}, "aeth": 7, "last_bar_utc": "2026-12-14T21:59:00Z"}`)

	status, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{row}}, fixed).Status(t.Context(), "")
	require.NoError(t, err)

	day := status.Days[0]
	assert.True(t, day.IsFinal)
	assert.False(t, *day.CoverageComplete)
	assert.Equal(t, []Coverage{
		{Chart: "peth", State: "ok"},
		{Chart: "pbtc", State: "ok"},
		{Chart: "fxeth", State: "incomplete"},
		{Chart: "fxbtc", State: StateUnknown},
		{Chart: "aeth", State: StateUnknown},
		{Chart: "abtc", State: StateUnknown},
	}, day.Coverage)
}

func TestNullCycleColumnsStayNull(t *testing.T) {
	t.Parallel()

	row := DayRow{TradingDay: "2026-12-15", RunStatus: "loading"}

	status, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{row}}, fixed).Status(t.Context(), "")
	require.NoError(t, err)

	day := status.Days[0]
	assert.Nil(t, day.LastCycleAt)
	assert.Nil(t, day.LastClosedMinute)
	assert.Nil(t, day.DataAgeSeconds)
	assert.Nil(t, day.Outcome)
	assert.Equal(t, []string{}, day.Alerts)
	require.Len(t, day.Charts, 6)

	for _, chart := range day.Charts {
		assert.Equal(t, StateUnknown, chart.State, chart.Chart)
	}
}

func TestACycleAfterTheClockIsAgeZero(t *testing.T) {
	t.Parallel()

	row := openDay()
	row.LastCycleFinishedAt = instant("2026-12-15T02:06:05Z")

	status, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{row}}, fixed).Status(t.Context(), "")
	require.NoError(t, err)
	assert.Equal(t, int64(0), *status.Days[0].DataAgeSeconds)
}

func TestAnUnparseableLastBarIsNull(t *testing.T) {
	t.Parallel()

	row := openDay()
	row.Charts = new(`{"peth": {"state": "ok", "last_bar_utc": "yesterday"}, "pbtc": {"state": "ok", "last_bar_utc": "2026-12-15T02:04:00"}}`)

	status, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{row}}, fixed).Status(t.Context(), "")
	require.NoError(t, err)
	assert.Nil(t, status.Days[0].Charts[0].LastBar)
	require.NotNil(t, status.Days[0].Charts[1].LastBar, "a naive last_bar_utc is read as UTC")
	assert.Equal(t, "2026-12-14T21:04:00-05:00", status.Days[0].Charts[1].LastBar.Format(time.RFC3339))
}

func TestMalformedJSONIsAnError(t *testing.T) {
	t.Parallel()

	for name, mutate := range map[string]func(*DayRow){
		"charts":   func(row *DayRow) { row.Charts = new(`[1, 2]`) },
		"coverage": func(row *DayRow) { row.Coverage = new(`{`) },
		"alerts":   func(row *DayRow) { row.Alerts = new(`{"a": 1}`) },
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()

			row := openDay()
			mutate(&row)

			_, err := New(&fakeRepository{installed: true, serving: true, days: []DayRow{row}}, fixed).Status(t.Context(), "")
			require.Error(t, err)
			assert.Contains(t, err.Error(), name)
			assert.Contains(t, err.Error(), "2026-12-15")
		})
	}
}

func TestANilClockReadsTheWallClock(t *testing.T) {
	t.Parallel()

	status, err := New(&fakeRepository{installed: true}, nil).Status(t.Context(), "")
	require.NoError(t, err)
	assert.False(t, status.AsOf.IsZero())
}

func TestTheHorizonIsReadOnlyWhileServing(t *testing.T) {
	t.Parallel()

	on := &fakeRepository{installed: true, serving: true, horizon: new("2026-11-30")}
	status, err := New(on, fixed).Status(t.Context(), "")
	require.NoError(t, err)
	require.NotNil(t, status.HorizonTD)
	assert.Equal(t, "2026-11-30", *status.HorizonTD)

	off := &fakeRepository{installed: true, serving: false, horizon: new("2026-11-30")}
	status, err = New(off, fixed).Status(t.Context(), "")
	require.NoError(t, err)
	assert.Nil(t, status.HorizonTD, "serving off reads nothing past the switch")
	assert.Zero(t, off.horizonCalls)
}

func TestALedgerWithoutHorizonStaysNull(t *testing.T) {
	t.Parallel()

	status, err := New(&fakeRepository{installed: true, serving: true}, fixed).Status(t.Context(), "")
	require.NoError(t, err)
	assert.Nil(t, status.HorizonTD, "the sst ledger has no horizon column")
}

func TestEveryReadIsOfTheRequestedZoneAndTheAnswerNamesIt(t *testing.T) {
	t.Parallel()

	for requested, want := range map[string]string{
		"": "Zone 1", "Zone 1": "Zone 1", "Zone 2": "Zone 2", "Zone 3": "Zone 3",
		"Zone 0": "Zone 0", "Zone 0.5": "Zone 0.5", "Zone 1.5": "Zone 1.5", "Zone 2.5": "Zone 2.5", "Zone 3.5": "Zone 3.5",
	} {
		t.Run(want+"/"+requested, func(t *testing.T) {
			t.Parallel()

			repository := &fakeRepository{installed: true, serving: true, days: []DayRow{openDay()}}

			status, err := New(repository, fixed).Status(t.Context(), requested)

			require.NoError(t, err)
			assert.Equal(t, want, status.Zone)
			assert.Equal(t, []string{want, want, want, want}, repository.zones)
		})
	}
}

func TestAnUnknownZoneIs422AndReadsNothing(t *testing.T) {
	t.Parallel()

	for _, name := range []string{"Zone 4", "zone 2", " Zone 2", "Zone 2 "} {
		repository := &fakeRepository{installed: true, serving: true}

		_, err := New(repository, fixed).Status(t.Context(), name)

		require.Error(t, err, name)
		assert.Equal(t, apperror.KindOf(apperror.Validation("")), apperror.KindOf(err), name)
		assert.Empty(t, repository.zones, "never answered from Zone 1: %q", name)
	}
}

func TestAnUnknownZoneMessageNamesEveryZoneOfTheTable(t *testing.T) {
	t.Parallel()

	_, err := New(&fakeRepository{installed: true}, fixed).Status(t.Context(), "Zone 4")

	var problem *apperror.Error

	require.ErrorAs(t, err, &problem)
	require.Len(t, problem.Violations(), 1)
	assert.Contains(t, fmt.Sprintf("%+v", problem.Violations()[0]),
		`must be one of ["Zone 0" "Zone 0.5" "Zone 1" "Zone 1.5" "Zone 2" "Zone 2.5" "Zone 3" "Zone 3.5"]`)
}
