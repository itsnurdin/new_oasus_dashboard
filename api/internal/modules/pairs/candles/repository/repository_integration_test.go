//go:build integration

package repository

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

// seed opens a throwaway schema and returns it with the reader over it. The table is created later by createTable, so
// Available can be asked before and after. Seeding writes only into the throwaway database; the code under test never
// does.
func seed(t *testing.T) (admin *gorm.DB, reader *Repository) {
	t.Helper()

	admin = pgtest.Open(t, "candles_it")

	return admin, New(admin)
}

func createTable(t *testing.T, admin *gorm.DB) {
	t.Helper()

	require.NoError(t, admin.Exec(`CREATE TABLE candles_m1 (
		chart text NOT NULL, ts timestamptz NOT NULL, open numeric NOT NULL, high numeric NOT NULL, low numeric NOT NULL,
		close numeric NOT NULL, volume numeric NULL, source text NOT NULL DEFAULT 'test', PRIMARY KEY (chart, ts))`).Error)
}

type minute struct {
	chart      string
	at         string // RFC 3339, UTC
	o, h, l, c float64
	volume     *float64
}

func insert(t *testing.T, admin *gorm.DB, minutes []minute) {
	t.Helper()

	for _, m := range minutes {
		require.NoError(t, admin.Exec(
			"INSERT INTO candles_m1 (chart, ts, open, high, low, close, volume) VALUES (?, ?::timestamptz, ?, ?, ?, ?, ?)",
			m.chart, m.at, m.o, m.h, m.l, m.c, m.volume).Error)
	}
}

func day(t *testing.T, value string) time.Time {
	t.Helper()

	parsed, err := time.Parse(time.DateOnly, value)
	require.NoError(t, err)

	return parsed
}

func TestAvailableFollowsTheTable(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)

	present, err := reader.Available(t.Context())
	require.NoError(t, err)
	assert.False(t, present, "no candles_m1: the route answers 503")

	createTable(t, admin)

	present, err = reader.Available(t.Context())
	require.NoError(t, err)
	assert.True(t, present, "asked per request, so a later load needs no restart")
}

// Trading day 8 Sep 2026 (7-8 Sep) is [7 Sep 17:00 EDT, 8 Sep 17:00 EDT) = [21:00Z, 21:00Z).
func TestCandlesAggregateOnTheETClockFromTheMinutes(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"peth", "2026-09-07T20:59:00Z", 1, 1, 1, 1, new(float64(1))},           // 16:59 ET of 7 Sep: previous trading day
		{"peth", "2026-09-07T21:14:00Z", 102, 102, 98, 99, nil},                 // inserted before 21:00 on purpose
		{"peth", "2026-09-07T21:00:00Z", 100, 101, 99, 100.5, new(float64(10))}, // 17:00 ET opens the day
		{"peth", "2026-09-07T21:01:00Z", 100.5, 103, 100, 102, new(float64(5))}, //
		{"peth", "2026-09-07T21:15:00Z", 99, 105, 97, 104, new(float64(2))},     // next 15-minute bucket
		{"peth", "2026-09-08T16:30:00Z", 110, 111, 109, 110.5, new(float64(7))}, // 12:30 ET
		{"peth", "2026-09-08T20:59:00Z", 120, 121, 119, 120.5, new(float64(3))}, // 16:59 ET: the last minute of the day
		{"peth", "2026-09-08T21:00:00Z", 130, 131, 129, 130.5, new(float64(4))}, // 17:00 ET: the next trading day
		{"fxbtc", "2026-09-07T21:00:00Z", 5, 6, 4, 5.5, nil},                    // another chart never leaks in
		{"fxbtc", "2026-09-07T21:01:00Z", 5.5, 7, 5, 6, nil},                    //
	})

	window := func(tf int) service.Query {
		return service.Query{
			Chart: "peth", TF: tf, Start: time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC),
		}
	}

	t.Run("tf 15 keeps first open, max high, min low, last close, summed volume and the gap", func(t *testing.T) {
		t.Parallel()

		got, err := reader.Candles(t.Context(), window(15))
		require.NoError(t, err)
		assert.Equal(t, []model.Candle{
			{Time: "2026-09-07 17:00:00", Open: 100, High: 103, Low: 98, Close: 99, Volume: new(float64(15))},
			{Time: "2026-09-07 17:15:00", Open: 99, High: 105, Low: 97, Close: 104, Volume: new(float64(2))},
			{Time: "2026-09-08 12:30:00", Open: 110, High: 111, Low: 109, Close: 110.5, Volume: new(float64(7))},
			{Time: "2026-09-08 16:45:00", Open: 120, High: 121, Low: 119, Close: 120.5, Volume: new(float64(3))},
		}, got, "17:00 opens the day, 16:59 closes it, 17:00 of D is excluded, hours 17:30-12:15 are a gap")
	})

	t.Run("tf 1 returns every stored minute", func(t *testing.T) {
		t.Parallel()

		got, err := reader.Candles(t.Context(), window(1))
		require.NoError(t, err)
		assert.Len(t, got, 6)
		assert.Equal(t, "2026-09-07 17:00:00", got[0].Time)
		assert.Equal(t, "2026-09-08 16:59:00", got[5].Time)
	})

	t.Run("tf 60 and 240 align to 17:00 ET", func(t *testing.T) {
		t.Parallel()

		got, err := reader.Candles(t.Context(), window(60))
		require.NoError(t, err)

		times := make([]string, 0, len(got))
		for _, candle := range got {
			times = append(times, candle.Time)
		}

		assert.Equal(t, []string{"2026-09-07 17:00:00", "2026-09-08 12:00:00", "2026-09-08 16:00:00"}, times)

		got, err = reader.Candles(t.Context(), window(240))
		require.NoError(t, err)

		times = times[:0]
		for _, candle := range got {
			times = append(times, candle.Time)
		}

		assert.Equal(t, []string{"2026-09-07 17:00:00", "2026-09-08 09:00:00", "2026-09-08 13:00:00"}, times)
	})

	t.Run("a bucket whose minutes all have a NULL volume has a NULL volume", func(t *testing.T) {
		t.Parallel()

		query := window(240)
		query.Chart = "fxbtc"

		got, err := reader.Candles(t.Context(), query)
		require.NoError(t, err)
		require.Len(t, got, 1)
		assert.Nil(t, got[0].Volume)
		assert.InDelta(t, 5.0, got[0].Open, 0)
		assert.InDelta(t, 6.0, got[0].Close, 0)
	})

	t.Run("an empty window and an unknown chart are empty, not an error", func(t *testing.T) {
		t.Parallel()

		query := window(15)
		query.Start, query.End = query.Start.AddDate(0, 1, 0), query.End.AddDate(0, 1, 0)

		got, err := reader.Candles(t.Context(), query)
		require.NoError(t, err)
		assert.Empty(t, got)

		query = window(15)
		query.Chart = "abtc"

		got, err = reader.Candles(t.Context(), query)
		require.NoError(t, err)
		assert.Empty(t, got)
	})

	t.Run("bounds are the ET clock of the chart's first and last stored minute, whatever the window", func(t *testing.T) {
		t.Parallel()

		first, last, err := reader.Bounds(t.Context(), "peth")
		require.NoError(t, err)
		assert.Equal(t, "2026-09-07 16:59:00", *first)
		assert.Equal(t, "2026-09-08 17:00:00", *last)

		first, last, err = reader.Bounds(t.Context(), "abtc")
		require.NoError(t, err)
		assert.Nil(t, first)
		assert.Nil(t, last)
	})
}

// On 1 Nov 2026 the clock falls back at 02:00 EDT to 01:00 EST. The ET clock of a series stays unique: the two 01:30
// minutes land in one 01:00 bucket (the chart needs one bar per ET time). The trading day is 25 hours long.
func TestTheFallBackDayFoldsTheRepeatedHourAndKeepsItsBoundaries(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"pbtc", "2026-10-31T20:59:00Z", 1, 1, 1, 1, nil},       // 16:59 EDT: previous trading day
		{"pbtc", "2026-10-31T21:00:00Z", 10, 12, 9, 11, nil},    // 17:00 EDT: opens trading day 1 Nov
		{"pbtc", "2026-11-01T05:30:00Z", 20, 21, 19, 20.5, nil}, // 01:30 EDT
		{"pbtc", "2026-11-01T06:30:00Z", 30, 31, 29, 30.5, nil}, // 01:30 EST, an hour later
		{"pbtc", "2026-11-01T21:59:00Z", 40, 41, 39, 40.5, nil}, // 16:59 EST: last minute of the day
		{"pbtc", "2026-11-01T22:00:00Z", 2, 2, 2, 2, nil},       // 17:00 EST: the next trading day
	})

	start, end, err := service.Window(day(t, "2026-11-01"), day(t, "2026-11-01"))
	require.NoError(t, err)

	got, err := reader.Candles(t.Context(), service.Query{Chart: "pbtc", TF: 60, Start: start, End: end})
	require.NoError(t, err)

	assert.Equal(t, []model.Candle{
		{Time: "2026-10-31 17:00:00", Open: 10, High: 12, Low: 9, Close: 11},
		{Time: "2026-11-01 01:00:00", Open: 20, High: 31, Low: 19, Close: 30.5},
		{Time: "2026-11-01 16:00:00", Open: 40, High: 41, Low: 39, Close: 40.5},
	}, got)
}

// After the fall-back the ET clock is EST (UTC-5): TD 11-02 (D50, the first Nov trading day of the archive) opens at
// 22:00Z and its buckets sit on the 17:00 EST wall clock. Nothing in the SQL may assume UTC-4.
func TestTD1102OpensAt1700ESTAnd4hBucketsFollowTheEstClock(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"fxbtc", "2026-11-01T21:59:00Z", 1, 1, 1, 1, nil},       // 16:59 EST: TD 11-01, outside
		{"fxbtc", "2026-11-01T22:00:00Z", 10, 12, 9, 11, nil},    // 17:00 EST: opens TD 11-02
		{"fxbtc", "2026-11-02T01:59:00Z", 20, 21, 19, 20.5, nil}, // 20:59 EST: still the 17:00 4h bucket
		{"fxbtc", "2026-11-02T02:00:00Z", 30, 31, 29, 30.5, nil}, // 21:00 EST: the 21:00 bucket
		{"fxbtc", "2026-11-02T21:59:00Z", 40, 41, 39, 40.5, nil}, // 16:59 EST: last minute of TD 11-02
		{"fxbtc", "2026-11-02T22:00:00Z", 2, 2, 2, 2, nil},       // 17:00 EST: TD 11-03, outside
	})

	start, end, err := service.Window(day(t, "2026-11-02"), day(t, "2026-11-02"))
	require.NoError(t, err)

	got, err := reader.Candles(t.Context(), service.Query{Chart: "fxbtc", TF: 240, Start: start, End: end})
	require.NoError(t, err)

	assert.Equal(t, []model.Candle{
		{Time: "2026-11-01 17:00:00", Open: 10, High: 21, Low: 9, Close: 20.5},
		{Time: "2026-11-01 21:00:00", Open: 30, High: 31, Low: 29, Close: 30.5},
		{Time: "2026-11-02 13:00:00", Open: 40, High: 41, Low: 39, Close: 40.5},
	}, got)
}

// On 8 Mar 2026 the clock jumps from 02:00 EST to 03:00 EDT: there is no 02:00 bucket, and that is a gap, not a bar.
func TestTheSpringForwardDayHasNoBucketForTheMissingHour(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"aeth", "2026-03-08T06:59:00Z", 1, 2, 0.5, 1.5, nil}, // 01:59 EST
		{"aeth", "2026-03-08T07:00:00Z", 3, 4, 2.5, 3.5, nil}, // 03:00 EDT
	})

	start, end, err := service.Window(day(t, "2026-03-08"), day(t, "2026-03-08"))
	require.NoError(t, err)

	got, err := reader.Candles(t.Context(), service.Query{Chart: "aeth", TF: 60, Start: start, End: end})
	require.NoError(t, err)

	times := make([]string, 0, len(got))
	for _, candle := range got {
		times = append(times, candle.Time)
	}

	assert.Equal(t, []string{"2026-03-08 01:00:00", "2026-03-08 03:00:00"}, times)
}

// The whole read path against a real table: 404 / 422 / 503 / 200 through the service.
func TestTheServiceOverTheRealRepository(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	svc := service.New(reader)
	request := service.Request{Chart: "peth", From: "2026-09-08", To: "2026-09-08"}

	_, err := svc.Candles(t.Context(), request)
	require.Error(t, err, "no table: 503")

	createTable(t, admin)

	series, err := svc.Candles(t.Context(), request)
	require.NoError(t, err)
	assert.Empty(t, series.Candles, "an empty window is a series, not an error")
	assert.Nil(t, series.First)

	insert(t, admin, []minute{{"peth", "2026-09-07T21:00:00Z", 100, 101, 99, 100.5, new(float64(10))}})

	series, err = svc.Candles(t.Context(), request)
	require.NoError(t, err)
	require.Len(t, series.Candles, 1)
	assert.Equal(t, "2026-09-07 17:00:00", series.Candles[0].Time)
	assert.Equal(t, "2026-09-07 17:00:00", *series.First)
}

// Spread (D29, migration 085): the spread of the bucket's last stored minute, read only when the column exists.
func TestSpreadIsTheLastMinuteSpreadOnceTheColumnExists(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"aeth", "2026-09-07T21:00:00Z", 1, 2, 0.5, 1.5, nil}, // 17:00 ET
		{"aeth", "2026-09-07T21:14:00Z", 2, 3, 1.5, 2.5, nil}, // 17:14 ET: the bucket's last minute
		{"aeth", "2026-09-07T21:15:00Z", 3, 4, 2.5, 3.5, nil}, // 17:15 ET: next bucket, spread NULL
	})

	query := service.Query{
		Chart: "aeth", TF: 15, Start: time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC),
	}

	before, err := reader.Candles(t.Context(), query)
	require.NoError(t, err, "a table loaded before 085 still answers")
	require.Len(t, before, 2)
	assert.Nil(t, before[0].Spread)

	require.NoError(t, admin.Exec(`ALTER TABLE candles_m1 ADD COLUMN spread integer NULL`).Error)
	require.NoError(t, admin.Exec(`UPDATE candles_m1 SET spread = 300 WHERE ts = '2026-09-07T21:00:00Z'`).Error)
	require.NoError(t, admin.Exec(`UPDATE candles_m1 SET spread = 260 WHERE ts = '2026-09-07T21:14:00Z'`).Error)

	after, err := reader.Candles(t.Context(), query)
	require.NoError(t, err, "asked per request: no restart after the migration")
	require.Len(t, after, 2)
	require.NotNil(t, after[0].Spread)
	assert.Equal(t, 260, *after[0].Spread, "the last minute's spread, not the first or the max")
	assert.Nil(t, after[1].Spread, "a last minute without spread stays NULL")
}

// D-56: the Zone 2 trading day 8 Sep 2026 = [7 Sep 23:00 EDT, 8 Sep 23:00 EDT) = [03:00Z, 03:00Z), no dead window;
// buckets start at 23:00 ET.
func TestZone2IsA24hDayWithBucketsFrom2300(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"peth", "2026-09-07T22:59:00Z", 1, 1, 1, 1, nil},                   // 18:59 ET of 7 Sep: the previous zone day
		{"peth", "2026-09-08T02:59:00Z", 2, 2, 2, 2, nil},                   // 22:59 ET of 7 Sep: the previous zone day
		{"peth", "2026-09-08T03:00:00Z", 10, 11, 9, 10.5, new(float64(1))},  // 23:00 ET opens the zone day
		{"peth", "2026-09-08T03:14:00Z", 10.5, 12, 10, 11, new(float64(2))}, // 23:14 ET
		{"peth", "2026-09-08T11:00:00Z", 20, 21, 19, 20.5, new(float64(3))}, // 07:00 ET: first Post minute
		{"peth", "2026-09-08T20:59:00Z", 30, 31, 29, 30.5, new(float64(4))}, // 16:59 ET
		{"peth", "2026-09-08T21:00:00Z", 40, 41, 39, 40.5, new(float64(5))}, // 17:00 ET: still the zone day
		{"peth", "2026-09-09T02:59:00Z", 50, 51, 49, 50.5, new(float64(6))}, // 22:59 ET of 8 Sep: last minute of the zone day
		{"peth", "2026-09-09T03:00:00Z", 60, 61, 59, 60.5, new(float64(7))}, // 23:00 ET of 8 Sep: next zone day
		{"fxbtc", "2026-09-08T03:00:00Z", 5, 6, 4, 5.5, nil},                // another chart never leaks in
	})

	times := func(candles []model.Candle) []string {
		out := make([]string, 0, len(candles))
		for _, candle := range candles {
			out = append(out, candle.Time)
		}

		return out
	}

	query := func(tf int, from, to string) service.Query {
		clock, ok := service.ClockOf("Zone 2")
		require.True(t, ok)

		start, end, err := service.WindowIn(day(t, from), day(t, to), clock)
		require.NoError(t, err)

		return service.Query{Chart: "peth", TF: tf, Zone: "Zone 2", Start: start, End: end}
	}

	got, err := reader.Candles(t.Context(), query(15, "2026-09-08", "2026-09-08"))
	require.NoError(t, err)
	assert.Equal(t, []string{
		"2026-09-07 23:00:00", "2026-09-08 07:00:00", "2026-09-08 16:45:00", "2026-09-08 17:00:00", "2026-09-08 22:45:00",
	}, times(got))

	got, err = reader.Candles(t.Context(), query(240, "2026-09-08", "2026-09-09"))
	require.NoError(t, err)
	assert.Equal(t, []string{
		"2026-09-07 23:00:00", "2026-09-08 07:00:00", "2026-09-08 15:00:00", "2026-09-08 19:00:00", "2026-09-08 23:00:00",
	}, times(got), "tf 240 buckets open 23, 03, 07, 11, 15, 19 of the zone day")

	// Zone 1 on the same table keeps its 17:00 origin.
	zone1 := service.Query{
		Chart: "peth", TF: 60, Start: time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC), End: time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC),
	}

	got, err = reader.Candles(t.Context(), zone1)
	require.NoError(t, err)
	assert.Equal(t, []string{"2026-09-07 18:00:00", "2026-09-07 22:00:00", "2026-09-07 23:00:00", "2026-09-08 07:00:00", "2026-09-08 16:00:00"},
		times(got), "Zone 1 keeps every minute of [17:00, 17:00), the 18:xx and 22:xx hours included")
}

// D-56: the Zone 3 trading day 8 Sep 2026 = [8 Sep 05:00, 9 Sep 05:00) EDT; buckets start at 05:00 ET.
func TestZone3IsA24hDayWithBucketsFrom0500(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createTable(t, admin)
	insert(t, admin, []minute{
		{"peth", "2026-09-08T08:59:00Z", 1, 1, 1, 1, nil}, // 04:59 ET: previous zone day
		{"peth", "2026-09-08T09:00:00Z", 2, 2, 2, 2, nil}, // 05:00 ET
		{"peth", "2026-09-09T08:59:00Z", 3, 3, 3, 3, nil}, // 04:59 ET of 9 Sep: last minute
		{"peth", "2026-09-09T09:00:00Z", 4, 4, 4, 4, nil}, // 05:00 ET of 9 Sep: next zone day
	})

	clock, ok := service.ClockOf("Zone 3")
	require.True(t, ok)

	start, end, err := service.WindowIn(day(t, "2026-09-08"), day(t, "2026-09-08"), clock)
	require.NoError(t, err)

	got, err := reader.Candles(t.Context(), service.Query{Chart: "peth", TF: 240, Zone: "Zone 3", Start: start, End: end})
	require.NoError(t, err)
	require.Len(t, got, 2)
	assert.Equal(t, []string{"2026-09-08 05:00:00", "2026-09-09 01:00:00"}, []string{got[0].Time, got[1].Time})
}
