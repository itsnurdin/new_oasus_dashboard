package repository

import (
	"fmt"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

// The statements are fixed text: only `?` placeholders vary, so no request value ever reaches the SQL string, and the
// one table is a constant. The ET clock of a stored minute is `ts AT TIME ZONE 'America/New_York'`; a bucket is
// date_bin over that wall clock with the origin at the zone day start (17:00 ET for Zone 1, 23:00 for Zone 2), so every
// bucket starts on a multiple of tf minutes after it (every tf of the enum divides 24 hours). The origin and the dead-window
// hours are bound parameters taken from the compile-time clock table, never from the request text. On the fall-back day the repeated 01:00-01:59 hour folds into one
// set of buckets, which keeps the ET times of a series unique. Spread (D29, migration 085) is the spread of the bucket's
// last stored minute; the column is read only when it exists (sqlHasSpread), else every bar carries NULL.
const (
	clockLayout = `'YYYY-MM-DD HH24:MI:SS'`

	sqlAvailable = `SELECT to_regclass('candles_m1') IS NOT NULL AS available`

	sqlHasSpread = `SELECT EXISTS (SELECT 1 FROM pg_attribute
	WHERE attrelid = to_regclass('candles_m1') AND attname = 'spread' AND NOT attisdropped) AS has_spread`

	spreadLast = `(array_agg(spread ORDER BY ts DESC))[1] AS spread`
	spreadNone = `NULL::integer AS spread`

	sqlCandlesHead = `SELECT to_char(bucket, ` + clockLayout + `) AS bucket_open,
	(array_agg(open ORDER BY ts ASC))[1]::float8 AS open,
	max(high)::float8 AS high,
	min(low)::float8 AS low,
	(array_agg(close ORDER BY ts DESC))[1]::float8 AS close,
	sum(volume)::float8 AS volume,
	`

	sqlCandlesMiddle = `
FROM (
	SELECT date_bin(make_interval(mins => ?), ts AT TIME ZONE 'America/New_York', make_timestamp(2000, 1, 1, ?, 0, 0)) AS bucket,
		ts, open, high, low, close, volume`

	sqlCandlesFrom = `
	FROM candles_m1
	WHERE chart = ? AND ts >= ? AND ts < ?`

	// sqlDeadWindow drops the minutes whose ET time of day is in [end hour, start hour): the dead window of a zone
	// whose day starts later than it ends (Zone 2: 17:00-22:59). Zone 1 has none and gets no clause.
	sqlDeadWindow = `
	AND ((ts AT TIME ZONE 'America/New_York')::time < make_time(?, 0, 0)
		OR (ts AT TIME ZONE 'America/New_York')::time >= make_time(?, 0, 0))`

	sqlCandlesTail = `
) AS minutes
GROUP BY bucket
ORDER BY bucket ASC`

	sqlBounds = `SELECT to_char(min(ts) AT TIME ZONE 'America/New_York', ` + clockLayout + `) AS first_clock,
	to_char(max(ts) AT TIME ZONE 'America/New_York', ` + clockLayout + `) AS last_clock
FROM candles_m1
WHERE chart = ?`
)

// buildCandles is the bucket aggregation SELECT and its arguments (tf, origin hour, chart, start, end and, for a zone with
// a dead window, the dead window's first and last hour). withSpread selects the spread of the last stored minute of each
// bucket; without it the bars carry NULL (table loaded before migration 085). A zone without a clock is an error: the
// service rejects it first, and the Zone 1 clock is never a silent default for it.
func buildCandles(query service.Query, withSpread bool) (string, []any, error) {
	clock, known := service.ClockOf(query.Zone)
	if !known {
		return "", nil, apperror.Internal(fmt.Errorf("candles: zone %q has no configured clock", query.Zone))
	}

	spread, inner := spreadNone, ""
	if withSpread {
		spread, inner = spreadLast, ", spread"
	}

	args := []any{query.TF, clock.DayStartHour, query.Chart, query.Start, query.End}
	dead := ""

	if clock.HasDeadWindow() {
		dead = sqlDeadWindow
		args = append(args, clock.DayEndHour, clock.DayStartHour)
	}

	return sqlCandlesHead + spread + sqlCandlesMiddle + inner + sqlCandlesFrom + dead + sqlCandlesTail, args, nil
}
