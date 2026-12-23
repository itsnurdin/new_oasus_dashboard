package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
)

func TestZoneRelationsAreSchemaQualifiedFromAFixedAllowList(t *testing.T) {
	t.Parallel()

	assert.Equal(t, map[zoneSource]string{
		sourceReleased: "oasus.pipeline_v1_row_zone",
		sourceLive:     "oasus_v1.pipeline_live_row_zone",
	}, zoneRelations)
}

func TestReleasedStatementBindsTheZoneChartAndDates(t *testing.T) {
	t.Parallel()

	statement, args, err := buildZoneRows(sourceReleased, "Zone 2'; DROP TABLE x; --", model.PETH,
		model.Range{From: new("2026-09-01"), To: new("2026-09-30")})
	require.NoError(t, err)

	assert.Equal(t, "SELECT array_to_json(header)::text AS header, array_to_json(cells)::text AS cells "+
		"FROM oasus.pipeline_v1_row_zone WHERE chart = ? AND zone = ? AND ts_et >= CAST(? AS date) "+
		"AND ts_et < CAST(? AS date) + 1 ORDER BY ts_et, part, row_no", statement)
	assert.NotContains(t, statement, "Zone 2")
	assert.NotContains(t, statement, "peth")
	assert.Equal(t, []any{"peth", "Zone 2'; DROP TABLE x; --", "2026-09-01", "2026-09-30"}, args)
}

func TestLiveStatementReadsTheZoneLiveViewInLedgerOrder(t *testing.T) {
	t.Parallel()

	statement, args, err := buildZoneRows(sourceLive, "Zone 2", model.PBTC, model.Range{})
	require.NoError(t, err)

	assert.Equal(t, "SELECT cells::text AS cells FROM oasus_v1.pipeline_live_row_zone WHERE chart = ? AND zone = ? "+
		"ORDER BY ts_et, seq, run_id", statement)
	assert.Equal(t, []any{"pbtc", "Zone 2"}, args)
}

// D-56: the date bounds are calendar dates in every zone (time[:10]). The web loads whole calendar dates and decides the
// owner day from them, so the hours of the zone never move the bounds.
func TestDatesAreCalendarDatesInEveryZone(t *testing.T) {
	t.Parallel()

	for _, zone := range []string{"Zone 2", "Zone 3", "Zone 9"} {
		statement, args, err := buildZoneRows(sourceLive, zone, model.PBTC,
			model.Range{From: new("2026-09-01"), To: new("2026-09-30")})
		require.NoError(t, err)

		assert.Equal(t, "SELECT cells::text AS cells FROM oasus_v1.pipeline_live_row_zone WHERE chart = ? AND zone = ? "+
			"AND ts_et >= CAST(? AS date) AND ts_et < CAST(? AS date) + 1 ORDER BY ts_et, seq, run_id", statement, zone)
		assert.Equal(t, []any{"pbtc", zone, "2026-09-01", "2026-09-30"}, args, zone)
	}
}

func TestOnlyISODatesNarrowTheRead(t *testing.T) {
	t.Parallel()

	statement, args, err := buildZoneRows(sourceLive, "Zone 2", model.PBTC, model.Range{From: new("2026-9-1"), To: new("")})
	require.NoError(t, err)

	assert.NotContains(t, statement, "CAST")
	assert.Equal(t, []any{"pbtc", "Zone 2"}, args, "other v1 date text is filtered in the service only")
}

func TestAnUnknownSourceIsRefused(t *testing.T) {
	t.Parallel()

	_, _, err := buildZoneRows(zoneSource(99), "Zone 2", model.PBTC, model.Range{})
	assert.Error(t, err)
}

func TestZipReleasedCellsKeepsTheLastDuplicateHeaderAndEmptiesNulls(t *testing.T) {
	t.Parallel()

	cells, err := zipCells(`["time","MR","MR","note"]`, `["2026-09-08 07:00:00","1","2",null]`)
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"time": "2026-09-08 07:00:00", "MR": "2", "note": ""}, cells)

	_, err = zipCells(`{}`, `[]`)
	require.Error(t, err)

	short, err := zipCells(`["a","b"]`, `["x"]`)
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"a": "x", "b": ""}, short, "a short row yields empty cells, as a short CSV record does")
}
