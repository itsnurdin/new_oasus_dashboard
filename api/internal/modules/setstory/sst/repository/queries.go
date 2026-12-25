package repository

import (
	"strings"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

// The statements are fixed text: only `?` placeholders vary, so no request value ever reaches the SQL string.
// They keep the FastAPI sst.py clauses, including the empty-zone match (row id 55 shows under every zone filter, D10).
const (
	columnsRecord = `id, timestamp, date, pair, story_action, type, zone, detection_zone, status,
	pips::float8 AS pips, aq_num::float8 AS aq_num, aq_type, action,
	array_to_json(glossary)::text AS glossary_json`
	columnCreatedAt = `, created_at`
	// columnsMaxCap exist only after migration 081; the repository selects them when the table has both.
	columnsMaxCap = `, max_cap::float8 AS max_cap, max_cap_cum::float8 AS max_cap_cum`

	whereZone   = ` AND (zone = ? OR zone = '')`
	whereWindow = ` AND timestamp >= ? AND timestamp < ?`
	wherePair   = ` AND pair = ?`

	orderNewestFirst       = ` ORDER BY timestamp DESC, id DESC`
	orderByPairNewestFirst = ` ORDER BY pair, timestamp DESC, id DESC`

	winnerStatus = `(status LIKE '%Winner%' OR status LIKE '%winner%' OR status IN ('eGVA', 'isoeGVA'))`

	sqlZones = `SELECT zone, COUNT(*) AS count FROM sst WHERE zone IS NOT NULL AND zone != '' GROUP BY zone ORDER BY zone`
	sqlDates = `SELECT DISTINCT date FROM sst WHERE (zone = ? OR zone = '') ORDER BY date DESC`
	// sqlTradingDates lists trading days: the stored ET wall clock (written as UTC) moved by the bound hours of the zone.
	sqlTradingDates = `SELECT DISTINCT (timestamp AT TIME ZONE 'UTC' + make_interval(hours => ?))::date AS date ` +
		`FROM sst WHERE (zone = ? OR zone = '') AND timestamp IS NOT NULL ORDER BY date DESC`
)

// buildRecords is the list and grouped SELECT.
func buildRecords(query service.RecordQuery) (string, []any) {
	var builder strings.Builder

	builder.WriteString("SELECT " + columnsRecord)

	if query.WithCreatedAt {
		builder.WriteString(columnCreatedAt)
	}

	if query.WithMaxCap {
		builder.WriteString(columnsMaxCap)
	}

	builder.WriteString(" FROM sst WHERE 1=1")

	var args []any

	if query.Zone != "" {
		builder.WriteString(whereZone)

		args = append(args, query.Zone)
	}

	args = appendWindow(&builder, args, query.Window)

	if query.Pair != "" {
		builder.WriteString(wherePair)

		args = append(args, query.Pair)
	}

	if query.Order == service.OrderByPairNewestFirst {
		builder.WriteString(orderByPairNewestFirst)
	} else {
		builder.WriteString(orderNewestFirst)
	}

	return builder.String(), args
}

// buildDates is the distinct-dates SELECT of one zone: the same predicate as the rows, the zone bound. Zone 1 (and an
// unknown zone) reads the stored date column; every other zone names trading days from the timestamp (D-56).
func buildDates(name string) (string, []any) {
	if clock, known := zone.Of(name); known && !zone.IsDefault(name) {
		return sqlTradingDates, []any{clock.DayShiftHours(), name}
	}

	return sqlDates, []any{name}
}

// buildWinnerHeads is the v1 DISTINCT ON (pair) winner SELECT.
func buildWinnerHeads(zone string, window *service.Window) (string, []any) {
	var builder strings.Builder

	builder.WriteString("SELECT DISTINCT ON (pair) " + columnsRecord + " FROM sst WHERE " + winnerStatus)

	var args []any

	if zone != "" {
		builder.WriteString(whereZone)

		args = append(args, zone)
	}

	args = appendWindow(&builder, args, window)
	builder.WriteString(" ORDER BY pair, timestamp DESC")

	return builder.String(), args
}

// buildWinnerChildren is the v1 children SELECT of one winner: its zone or the empty zone, oldest first per pair.
func buildWinnerChildren(zone string, window *service.Window) (string, []any) {
	var builder strings.Builder

	builder.WriteString("SELECT " + columnsRecord + " FROM sst WHERE (zone = ? OR zone = '')")

	args := appendWindow(&builder, []any{zone}, window)
	builder.WriteString(" ORDER BY pair, timestamp ASC")

	return builder.String(), args
}

func appendWindow(builder *strings.Builder, args []any, window *service.Window) []any {
	if window == nil {
		return args
	}

	builder.WriteString(whereWindow)

	return append(args, window.Start, window.End)
}
