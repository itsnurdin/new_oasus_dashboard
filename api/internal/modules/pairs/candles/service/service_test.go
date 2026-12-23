package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
)

type stubRepository struct {
	available    bool
	availableErr error
	candles      []model.Candle
	candlesErr   error
	first, last  *string
	boundsErr    error

	query   Query
	queried bool
}

func (s *stubRepository) Available(context.Context) (bool, error) { return s.available, s.availableErr }

func (s *stubRepository) Candles(_ context.Context, query Query) ([]model.Candle, error) {
	s.query, s.queried = query, true

	return s.candles, s.candlesErr
}

func (s *stubRepository) Bounds(context.Context, string) (first, last *string, err error) {
	return s.first, s.last, s.boundsErr
}

func request(chart, from, to string, tf *int) Request {
	return Request{Chart: chart, From: from, To: to, TF: tf}
}

func TestCandlesAnswersTheSeriesOfOneChart(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{
		available: true, first: new("2026-08-31 17:00:00"), last: new("2026-09-30 16:59:00"),
		candles: []model.Candle{{Time: "2026-09-07 17:00:00", Open: 1, High: 3, Low: 0.5, Close: 2, Volume: new(10.0)}},
	}

	series, err := New(stub).Candles(t.Context(), request("peth", "2026-09-08", "2026-09-08", new(5)))
	require.NoError(t, err)

	assert.Equal(t, Query{
		Chart: "peth", TF: 5, Start: time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC),
	}, stub.query)
	assert.Equal(t, "peth", series.Chart)
	assert.Equal(t, 5, series.TF)
	assert.Equal(t, "2026-09-08", series.From.Format(time.DateOnly))
	assert.Equal(t, "2026-09-08", series.To.Format(time.DateOnly))
	assert.Len(t, series.Candles, 1)
	assert.Equal(t, new("2026-08-31 17:00:00"), series.First)
	assert.Equal(t, new("2026-09-30 16:59:00"), series.Last)
}

func TestCandlesDefaultsTheTimeframeTo15(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{available: true}

	series, err := New(stub).Candles(t.Context(), request("fxbtc", "2026-09-08", "2026-09-08", nil))
	require.NoError(t, err)

	assert.Equal(t, 15, series.TF)
	assert.Equal(t, 15, stub.query.TF)
}

func TestCandlesOfAnEmptyWindowIsAnEmptySliceNotNull(t *testing.T) {
	t.Parallel()

	series, err := New(&stubRepository{available: true}).Candles(t.Context(), request("aeth", "2026-10-05", "2026-10-05", new(60)))
	require.NoError(t, err)

	assert.NotNil(t, series.Candles)
	assert.Empty(t, series.Candles)
	assert.Nil(t, series.First)
	assert.Nil(t, series.Last)
}

func TestEveryChartIsServed(t *testing.T) {
	t.Parallel()

	for _, chart := range []string{"peth", "pbtc", "fxeth", "fxbtc", "aeth", "abtc"} {
		_, err := New(&stubRepository{available: true}).Candles(t.Context(), request(chart, "2026-09-08", "2026-09-08", nil))
		require.NoError(t, err, chart)
	}
}

func TestCandlesRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name      string
		request   Request
		kind      apperror.Kind
		parameter string
	}{
		{"unknown chart", request("ethusd", "2026-09-08", "2026-09-08", nil), apperror.KindNotFound, ""},
		{"upper-case chart", request("PETH", "2026-09-08", "2026-09-08", nil), apperror.KindNotFound, ""},
		{"bad timeframe", request("peth", "2026-09-08", "2026-09-08", new(7)), apperror.KindValidation, "tf"},
		{"zero timeframe", request("peth", "2026-09-08", "2026-09-08", new(0)), apperror.KindValidation, "tf"},
		{"bad from", request("peth", "08-09-2026", "2026-09-08", nil), apperror.KindValidation, "from"},
		{"impossible from", request("peth", "2026-02-30", "2026-09-08", nil), apperror.KindValidation, "from"},
		{"bad to", request("peth", "2026-09-08", "tomorrow", nil), apperror.KindValidation, "to"},
		{"to before from", request("peth", "2026-09-09", "2026-09-08", nil), apperror.KindValidation, "to"},
		{"window over 31 days", request("peth", "2026-09-01", "2026-10-02", nil), apperror.KindValidation, "to"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			stub := &stubRepository{available: true}

			_, err := New(stub).Candles(t.Context(), test.request)
			require.Error(t, err)
			assert.Equal(t, test.kind, apperror.KindOf(err))
			assert.False(t, stub.queried, "a rejected request never reaches the database")

			if test.parameter != "" {
				assert.Equal(t, test.parameter, violatedParameter(t, err))
			}
		})
	}
}

func TestCandlesReportsEveryBadParameterAtOnce(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{available: true}).Candles(t.Context(), request("peth", "x", "y", new(7)))

	appErr, ok := errors.AsType[*apperror.Error](err)
	require.True(t, ok)
	assert.Len(t, appErr.Violations(), 3)
}

func TestCandlesAnswers503WhenThePriceFeedIsNotLoaded(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{available: false}

	_, err := New(stub).Candles(t.Context(), request("peth", "2026-09-08", "2026-09-08", nil))
	require.Error(t, err)

	appErr, ok := errors.AsType[*apperror.Error](err)
	require.True(t, ok)
	assert.Equal(t, apperror.KindUnavailable, appErr.Kind())
	assert.Equal(t, "price feed not loaded", appErr.Detail())
	assert.False(t, stub.queried)
}

func TestCandlesChecksTheChartBeforeTheFeed(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{available: false}).Candles(t.Context(), request("nope", "2026-09-08", "2026-09-08", nil))
	assert.Equal(t, apperror.KindNotFound, apperror.KindOf(err), "404 wins over 503")
}

func TestCandlesPassesStoreFailuresThrough(t *testing.T) {
	t.Parallel()

	boom := errors.New("boom")

	for name, stub := range map[string]*stubRepository{
		"availability": {availableErr: boom},
		"candles":      {available: true, candlesErr: boom},
		"bounds":       {available: true, boundsErr: boom},
	} {
		_, err := New(stub).Candles(t.Context(), request("peth", "2026-09-08", "2026-09-08", nil))
		require.ErrorIs(t, err, boom, name)
	}
}

func zoned(chart, from, to string, tf *int, zone *string) Request {
	return Request{Chart: chart, From: from, To: to, TF: tf, Zone: zone}
}

// Zone 1, spelled or missing, is one and the same query: the Zone 1 window, no zone on the query or the series.
func TestCandlesInZone1IsByteIdenticalToNoZone(t *testing.T) {
	t.Parallel()

	for name, zone := range map[string]*string{"missing": nil, "explicit": new("Zone 1"), "empty": new("")} {
		stub := &stubRepository{available: true}

		series, err := New(stub).Candles(t.Context(), zoned("peth", "2026-09-08", "2026-09-08", new(5), zone))
		require.NoError(t, err, name)

		assert.Equal(t, Query{
			Chart: "peth", TF: 5, Start: time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC),
		}, stub.query, name)
		assert.Empty(t, series.Zone, name)
	}
}

func TestCandlesInZone2UsesTheZone2WindowAndNamesTheZone(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{available: true}

	series, err := New(stub).Candles(t.Context(), zoned("peth", "2026-09-08", "2026-09-08", new(240), new("Zone 2")))
	require.NoError(t, err)

	assert.Equal(t, Query{
		Chart: "peth", TF: 240, Zone: "Zone 2",
		// D-56: the Zone 2 day ends 23:00 ET.
		Start: time.Date(2026, 9, 8, 3, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 9, 3, 0, 0, 0, time.UTC),
	}, stub.query)
	assert.Equal(t, "Zone 2", series.Zone)
}

// A zone with no configured clock never falls back to the Zone 1 window: 422 naming zone, nothing read.
func TestCandlesRejectsAZoneWithoutAClock(t *testing.T) {
	t.Parallel()

	for _, zone := range []string{"Zone 4", "Zone 8", "zone 2", "Zone 2 ", " Zone 2", "Zone 9", "Z"} {
		stub := &stubRepository{available: true}

		_, err := New(stub).Candles(t.Context(), zoned("peth", "2026-09-08", "2026-09-08", nil, new(zone)))
		require.Error(t, err, zone)
		assert.Equal(t, apperror.KindValidation, apperror.KindOf(err), zone)
		assert.Equal(t, "zone", violatedParameter(t, err), zone)
		assert.False(t, stub.queried, zone)
	}
}

func TestCandlesReportsABadZoneTogetherWithTheOtherBadParameters(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{available: true}).Candles(t.Context(), zoned("peth", "x", "2026-09-08", new(7), new("Zone 4")))

	appErr, ok := errors.AsType[*apperror.Error](err)
	require.True(t, ok)
	assert.Len(t, appErr.Violations(), 3, "from, tf and zone in one 422")
}

func TestCandlesChecksTheChartBeforeTheZone(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{available: true}).Candles(t.Context(), zoned("nope", "2026-09-08", "2026-09-08", nil, new("Zone 4")))
	assert.Equal(t, apperror.KindNotFound, apperror.KindOf(err))
}
