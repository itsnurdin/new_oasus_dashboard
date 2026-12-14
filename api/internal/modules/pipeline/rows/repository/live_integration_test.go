//go:build integration

package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

// liveFixture is a minimal stand-in for the P3_032 views pipeline_live_row and pipeline_live_serving: the same column
// names and types used by the API, the switch filter inside pipeline_live_row. Its source tables are fixture-only.
const liveFixture = `
CREATE TABLE fixture_switch (id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL, horizon date);
INSERT INTO fixture_switch (enabled, horizon) VALUES (false, '2026-11-30');
CREATE TABLE fixture_row (run_id bigint NOT NULL, chart text NOT NULL, ts_et timestamp(0) NOT NULL, seq smallint NOT NULL,
	cells jsonb NOT NULL);
CREATE VIEW pipeline_live_serving AS SELECT s.enabled AS serving_enabled, s.horizon AS horizon_td FROM fixture_switch s;
CREATE VIEW pipeline_live_row AS SELECT r.run_id, r.chart, r.ts_et, r.seq, r.cells FROM fixture_row r
	WHERE (SELECT s.enabled FROM fixture_switch s);
INSERT INTO fixture_row VALUES
	(7, 'pbtc', '2026-12-01 09:30:00', 1, '{"time": "2026-12-01 09:30:00", "MC_id": "b", "AQnum": 1.5}'),
	(7, 'pbtc', '2026-12-01 09:30:00', 0, '{"time": "2026-12-01 09:30:00", "MC_id": "a", "MR": null}'),
	(7, 'pbtc', '2026-11-30 17:01:00', 0, '{"time": "2026-11-30 17:01:00", "MC_id": "first"}'),
	(7, 'peth', '2026-12-01 10:00:00', 0, '{"time": "2026-12-01 10:00:00", "MC_id": "other chart"}');`

func liveReadOnlyRole(t *testing.T, database *gorm.DB) string {
	t.Helper()

	var schema string
	require.NoError(t, database.Raw("SELECT current_schema()").Scan(&schema).Error)

	role := "ro_" + schema
	require.NoError(t, database.Exec("CREATE ROLE "+role+" NOLOGIN").Error)
	t.Cleanup(func() {
		_ = database.Exec("DROP OWNED BY " + role).Error
		_ = database.Exec("DROP ROLE IF EXISTS " + role).Error
	})
	require.NoError(t, database.Exec("GRANT USAGE ON SCHEMA "+schema+" TO "+role).Error)

	return role
}

func asLiveRole(t *testing.T, database *gorm.DB, role string, check func(live *Live)) {
	t.Helper()

	require.NoError(t, database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SET LOCAL ROLE " + role).Error; err != nil {
			return err
		}

		check(NewLive(tx))

		return nil
	}))
}

func mcIDs(records []model.LiveRecord) []string {
	ids := make([]string, 0, len(records))
	for _, record := range records {
		ids = append(ids, record.Cells["MC_id"])
	}

	return ids
}

func TestLiveReadsThePipelineViewsAsAReadOnlyRole(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "pipeline_live_it")
	role := liveReadOnlyRole(t, database)

	asLiveRole(t, database, role, func(live *Live) {
		serving, err := live.Serving(t.Context())
		require.NoError(t, err)
		assert.Equal(t, model.Live{}, serving, "views missing before P3_032 = serving off, no error")
	})

	require.NoError(t, database.Exec(liveFixture).Error)
	require.NoError(t, database.Exec("GRANT SELECT ON pipeline_live_row, pipeline_live_serving TO "+role).Error)

	asLiveRole(t, database, role, func(live *Live) {
		serving, err := live.Serving(t.Context())
		require.NoError(t, err)
		assert.Equal(t, model.Live{}, serving, "switch off")
	})

	require.NoError(t, database.Exec("UPDATE fixture_switch SET enabled = true").Error)

	asLiveRole(t, database, role, func(live *Live) {
		serving, err := live.Serving(t.Context())
		require.NoError(t, err)
		assert.Equal(t, model.Live{Enabled: true, HorizonTD: "2026-11-30"}, serving)

		records, err := live.Rows(t.Context(), model.PBTC, model.Range{})
		require.NoError(t, err)
		assert.Equal(t, []string{"first", "a", "b"}, mcIDs(records), "ts_et then seq; one chart only")
		assert.Equal(t, "1.5", records[2].Cells["AQnum"])
		assert.Empty(t, records[1].Cells["MR"])

		records, err = live.Rows(t.Context(), model.PBTC, model.Range{From: new("2026-12-01"), To: new("2026-12-01")})
		require.NoError(t, err)
		assert.Equal(t, []string{"a", "b"}, mcIDs(records), "calendar-date bounds on ts_et, both inclusive")

		records, err = live.Rows(t.Context(), model.PBTC, model.Range{From: new("not a date"), To: new("")})
		require.NoError(t, err)
		assert.Len(t, records, 3, "a non-ISO bound is left to the service filter")
	})

	require.NoError(t, database.Exec("UPDATE fixture_switch SET horizon = NULL").Error)

	asLiveRole(t, database, role, func(live *Live) {
		serving, err := live.Serving(t.Context())
		require.NoError(t, err)
		assert.False(t, serving.Enabled, "no release horizon = nothing to serve live")
	})
}
