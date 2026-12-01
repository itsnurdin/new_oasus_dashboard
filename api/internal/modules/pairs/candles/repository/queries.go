package repository

import "github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"

// The statements are fixed text: only `?` placeholders vary, so no request value ever reaches the SQL string, and the
// one table is a constant. The ET clock of a stored minute is `ts AT TIME ZONE 'America/New_York'`; a bucket is
// date_bin over that wall clock with the origin at 17:00, so every bucket starts on a multiple of tf minutes after
// 17:00 ET (every tf of the enum divides 24 hours). On the fall-back day the repeated 01:00-01:59 hour folds into one
// set of buckets, which keeps the ET times of a series unique.
const (
	clockLayout = `'YYYY-MM-DD HH24:MI:SS'`

	sqlAvailable = `SELECT to_regclass('candles_m1') IS NOT NULL AS available`

	sqlCandles = `SELECT to_char(bucket, ` + clockLayout + `) AS bucket_open,
	(array_agg(open ORDER BY ts ASC))[1]::float8 AS open,
	max(high)::float8 AS high,
	min(low)::float8 AS low,
	(array_agg(close ORDER BY ts DESC))[1]::float8 AS close,
	sum(volume)::float8 AS volume
FROM (
	SELECT date_bin(make_interval(mins => ?), ts AT TIME ZONE 'America/New_York', TIMESTAMP '2000-01-01 17:00:00') AS bucket,
		ts, open, high, low, close, volume
	FROM candles_m1
	WHERE chart = ? AND ts >= ? AND ts < ?
) AS minutes
GROUP BY bucket
ORDER BY bucket ASC`

	sqlBounds = `SELECT to_char(min(ts) AT TIME ZONE 'America/New_York', ` + clockLayout + `) AS first_clock,
	to_char(max(ts) AT TIME ZONE 'America/New_York', ` + clockLayout + `) AS last_clock
FROM candles_m1
WHERE chart = ?`
)

// buildCandles is the bucket aggregation SELECT and its arguments (tf, chart, start, end).
func buildCandles(query service.Query) (string, []any) {
	return sqlCandles, []any{query.TF, query.Chart, query.Start, query.End}
}
