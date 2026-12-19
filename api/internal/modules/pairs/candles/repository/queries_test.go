package repository

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

func build(t *testing.T, query service.Query, withSpread bool) (string, []any) {
	t.Helper()

	statement, args, err := buildCandles(query, withSpread)
	require.NoError(t, err)

	return statement, args
}

func TestBuildCandlesBindsEveryValueAsAParameter(t *testing.T) {
	t.Parallel()

	start := time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC)
	end := time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC)

	statement, args := build(t, service.Query{Chart: "peth'; --", TF: 60, Start: start, End: end}, true)

	assert.NotContains(t, statement, "peth", "the chart never enters the SQL text")
	assert.Contains(t, statement, "WHERE chart = ? AND ts >= ? AND ts < ?")
	assert.Equal(t, []any{60, 17, "peth'; --", start, end}, args)
}

func TestBuildCandlesAnchorsBucketsAtTheZoneDayStartOnTheETClock(t *testing.T) {
	t.Parallel()

	statement, args := build(t, service.Query{TF: 15}, false)

	assert.Contains(t, statement, "date_bin(make_interval(mins => ?), ts AT TIME ZONE 'America/New_York', make_timestamp(2000, 1, 1, ?, 0, 0))")
	assert.Equal(t, 17, args[1], "the zero Query is Zone 1: origin 17:00")
	assert.Contains(t, statement, "(array_agg(open ORDER BY ts ASC))[1]", "first open")
	assert.Contains(t, statement, "(array_agg(close ORDER BY ts DESC))[1]", "last close")
	assert.Contains(t, statement, "max(high)")
	assert.Contains(t, statement, "min(low)")
	assert.Contains(t, statement, "sum(volume)", "sum is NULL when every minute volume is NULL")
	assert.True(t, strings.HasSuffix(statement, "ORDER BY bucket ASC"))
}

func TestBuildCandlesTakesTheSpreadOfTheLastMinuteOnlyWhenTheColumnExists(t *testing.T) {
	t.Parallel()

	with, _ := build(t, service.Query{}, true)
	assert.Contains(t, with, "(array_agg(spread ORDER BY ts DESC))[1] AS spread", "spread of the bucket's last stored minute")
	assert.Contains(t, with, "ts, open, high, low, close, volume, spread\n\tFROM candles_m1")

	without, _ := build(t, service.Query{}, false)
	assert.Contains(t, without, "NULL::integer AS spread", "a table loaded before migration 085 still answers")
	assert.NotContains(t, without, "array_agg(spread")
	assert.Contains(t, without, "ts, open, high, low, close, volume\n\tFROM candles_m1")
}

func TestStatementsReadOnlyTheCandlesTable(t *testing.T) {
	t.Parallel()

	withSpread, _ := build(t, service.Query{}, true)
	withoutSpread, _ := build(t, service.Query{}, false)
	zone2, _ := build(t, service.Query{Zone: "Zone 2"}, true)

	for _, statement := range []string{sqlAvailable, sqlHasSpread, withSpread, withoutSpread, zone2, sqlBounds} {
		upper := strings.ToUpper(statement)
		assert.True(t, strings.HasPrefix(upper, "SELECT "), statement)

		for _, write := range []string{"INSERT ", "UPDATE ", "DELETE ", "DROP ", "TRUNCATE ", "ALTER ", "CREATE "} {
			assert.NotContains(t, upper, write)
		}
	}
}

func TestBuildCandlesZone1HasNoDeadWindowFilter(t *testing.T) {
	t.Parallel()

	statement, args := build(t, service.Query{Chart: "peth", TF: 15}, false)

	assert.NotContains(t, statement, "make_time(")
	assert.Len(t, args, 5)

	explicit, explicitArgs := build(t, service.Query{Chart: "peth", TF: 15, Zone: "Zone 1"}, false)
	assert.Equal(t, statement, explicit)
	assert.Equal(t, args[:2], explicitArgs[:2])
}

// Zone 2: origin 23:00 (so tf 240 opens 23, 03, 07, 11, 15) and the 17:00-22:59 ET dead window is filtered out of the
// continuous instant window. Every value, the hours too, is a bound parameter.
func TestBuildCandlesZone2AnchorsAt2300AndDropsTheDeadWindow(t *testing.T) {
	t.Parallel()

	start := time.Date(2026, 9, 8, 3, 0, 0, 0, time.UTC)
	end := time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC)

	statement, args := build(t, service.Query{Chart: "peth", TF: 240, Zone: "Zone 2", Start: start, End: end}, true)

	assert.Contains(t, statement, "make_timestamp(2000, 1, 1, ?, 0, 0)")
	assert.Contains(t, statement, "(ts AT TIME ZONE 'America/New_York')::time < make_time(?, 0, 0)")
	assert.Contains(t, statement, "(ts AT TIME ZONE 'America/New_York')::time >= make_time(?, 0, 0)")
	assert.NotContains(t, statement, "Zone")
	assert.Equal(t, []any{240, 23, "peth", start, end, 17, 23}, args)
	assert.Equal(t, 1+1+3+2, strings.Count(statement, "?"), "tf, origin, chart, start, end, dead window from and to")
}

// The service rejects an unknown zone with a 422 before the repository; the repository still never builds a statement
// for a zone without a clock (never the Zone 1 clock by default).
func TestBuildCandlesRefusesAZoneWithoutAClock(t *testing.T) {
	t.Parallel()

	statement, args, err := buildCandles(service.Query{Chart: "peth", TF: 15, Zone: "Zone 1'; DROP TABLE x; --"}, false)

	require.Error(t, err)
	assert.Empty(t, statement)
	assert.Nil(t, args)
}
