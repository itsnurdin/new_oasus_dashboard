//go:build integration

package repository

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

// The fixture is a minimal stand-in for the P3_031 views (spec 5.6): the same column names and types, the serving
// filter inside sst_live_status, and a one-column sst_live_serving. Their source tables are fixture-only.
const fixture = `
CREATE TABLE fixture_serving (id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL);
INSERT INTO fixture_serving (enabled) VALUES (false);
CREATE TABLE fixture_day (
	trading_day date NOT NULL, run_status text NOT NULL, is_final_day boolean NOT NULL, coverage_complete boolean,
	coverage jsonb, rows_served bigint NOT NULL, rows_provisional bigint NOT NULL, rows_withdrawn bigint NOT NULL,
	last_cycle_finished_at timestamptz, last_cut_utc timestamptz, outcome text, charts jsonb, alerts text[]);
CREATE VIEW sst_live_serving AS SELECT s.enabled AS serving_enabled FROM fixture_serving s;
CREATE VIEW sst_live_status AS
	SELECT d.* FROM fixture_day d WHERE (SELECT s.enabled FROM fixture_serving s) ORDER BY d.trading_day DESC LIMIT 3;
-- Columns left out of an INSERT are NULL: no cycle yet, or a day still open.
INSERT INTO fixture_day (trading_day, run_status, is_final_day, rows_served, rows_provisional, rows_withdrawn,
	last_cycle_finished_at, last_cut_utc, outcome, charts, alerts) VALUES
	('2026-12-15', 'loading', false, 14, 14, 1, '2026-12-15T02:05:31.25Z', '2026-12-15T02:05:00Z', 'degraded',
	 '{"fxeth": {"state": "down", "reason": "bridge timeout", "last_bar_utc": "2026-12-15T01:51:00Z"}}', '{"fxeth down"}');
INSERT INTO fixture_day (trading_day, run_status, is_final_day, coverage_complete, coverage, rows_served,
	rows_provisional, rows_withdrawn) VALUES
	('2026-12-14', 'complete', true, false, '{"peth": "ok", "fxeth": "incomplete"}', 40, 0, 0);
INSERT INTO fixture_day (trading_day, run_status, is_final_day, coverage, coverage_complete, rows_served,
	rows_provisional, rows_withdrawn, charts, alerts) VALUES
	('2026-12-13', 'complete', true, '{}', true, 1, 0, 0, '{}', '{}'),
	('2026-12-12', 'complete', true, '{}', true, 1, 0, 0, '{}', '{}');`

// readOnlyRole creates a role with SELECT on the two views only (like oasus_ro on the VM) and drops it at the end.
func readOnlyRole(t *testing.T, database *gorm.DB) string {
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

// asRole runs check with a Repository whose transaction runs as role.
func asRole(t *testing.T, database *gorm.DB, role string, check func(repository *Repository)) {
	t.Helper()

	require.NoError(t, database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SET LOCAL ROLE " + role).Error; err != nil {
			return err
		}

		check(New(tx, SetStory))

		return nil
	}))
}

func TestRepositoryReadsTheLiveViewsAsAReadOnlyRole(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "live_status_it")
	role := readOnlyRole(t, database)

	asRole(t, database, role, func(repository *Repository) {
		installed, err := repository.Installed(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.False(t, installed, "views missing before P3_031")
	})

	require.NoError(t, database.Exec(fixture).Error)
	require.NoError(t, database.Exec("GRANT SELECT ON sst_live_status, sst_live_serving TO "+role).Error)

	asRole(t, database, role, func(repository *Repository) {
		installed, err := repository.Installed(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.True(t, installed)

		serving, err := repository.ServingEnabled(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.False(t, serving)

		days, err := repository.Days(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.Empty(t, days, "the view lists no day while serving is off")
	})

	require.NoError(t, database.Exec("UPDATE fixture_serving SET enabled = true").Error)

	asRole(t, database, role, func(repository *Repository) {
		serving, err := repository.ServingEnabled(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.True(t, serving)

		days, err := repository.Days(t.Context(), "Zone 1")
		require.NoError(t, err)
		require.Len(t, days, 3, "newest three")

		assert.Equal(t, []string{"2026-12-15", "2026-12-14", "2026-12-13"},
			[]string{days[0].TradingDay, days[1].TradingDay, days[2].TradingDay})

		open := days[0]
		assert.Equal(t, "loading", open.RunStatus)
		assert.False(t, open.IsFinalDay)
		assert.Nil(t, open.CoverageComplete)
		assert.Nil(t, open.Coverage)
		assert.Equal(t, []int64{14, 14, 1}, []int64{open.RowsServed, open.RowsProvisional, open.RowsWithdrawn})
		require.NotNil(t, open.LastCycleFinishedAt)
		assert.True(t, open.LastCycleFinishedAt.Equal(time.Date(2026, 12, 15, 2, 5, 31, 250_000_000, time.UTC)))
		require.NotNil(t, open.LastCutUTC)
		assert.True(t, open.LastCutUTC.Equal(time.Date(2026, 12, 15, 2, 5, 0, 0, time.UTC)))
		assert.Equal(t, "degraded", *open.Outcome)
		assert.JSONEq(t, `{"fxeth": {"state": "down", "reason": "bridge timeout", "last_bar_utc": "2026-12-15T01:51:00Z"}}`, *open.Charts)
		assert.JSONEq(t, `["fxeth down"]`, *open.Alerts)

		final := days[1]
		assert.True(t, final.IsFinalDay)
		require.NotNil(t, final.CoverageComplete)
		assert.False(t, *final.CoverageComplete)
		assert.JSONEq(t, `{"peth": "ok", "fxeth": "incomplete"}`, *final.Coverage)
		assert.Nil(t, final.LastCycleFinishedAt)
		assert.Nil(t, final.Charts)
		assert.Nil(t, final.Alerts)

		status, err := service.New(repository, func() time.Time { return time.Date(2026, 12, 15, 2, 6, 0, 0, time.UTC) }).Status(t.Context(), "")
		require.NoError(t, err)
		assert.Equal(t, "2026-12-14T21:04:00-05:00", status.Days[0].LastClosedMinute.Format(time.RFC3339))
		assert.Equal(t, "incomplete", status.Days[1].Coverage[2].State)
	})
}

func TestTheReadOnlyRoleCannotReadTheSourceTables(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "live_status_ro_it")
	role := readOnlyRole(t, database)
	require.NoError(t, database.Exec(fixture).Error)
	require.NoError(t, database.Exec("GRANT SELECT ON sst_live_status, sst_live_serving TO "+role).Error)

	err := database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("SET LOCAL ROLE " + role).Error; err != nil {
			return err
		}

		return tx.Exec("SELECT 1 FROM fixture_day").Error
	})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "permission denied")
}

// pipelineFixture stands in for the P3_032 views pipeline_live_status (same columns as sst_live_status) and
// pipeline_live_serving (serving_enabled + horizon_td).
const pipelineFixture = `
CREATE TABLE fixture_pipeline_switch (id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL,
	horizon date);
INSERT INTO fixture_pipeline_switch (enabled, horizon) VALUES (true, '2026-11-30');
CREATE VIEW pipeline_live_serving AS SELECT s.enabled AS serving_enabled, s.horizon AS horizon_td
	FROM fixture_pipeline_switch s;
CREATE VIEW pipeline_live_status AS SELECT d.* FROM fixture_day d ORDER BY d.trading_day DESC LIMIT 3;`

func TestRepositoryReadsThePipelineLedgerViews(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "pipeline_status_it")
	role := readOnlyRole(t, database)
	require.NoError(t, database.Exec(fixture).Error)
	require.NoError(t, database.Exec(pipelineFixture).Error)

	check := func(ledger Ledger, assertions func(repository *Repository)) {
		require.NoError(t, database.Transaction(func(tx *gorm.DB) error {
			if err := tx.Exec("SET LOCAL ROLE " + role).Error; err != nil {
				return err
			}

			assertions(New(tx, ledger))

			return nil
		}))
	}

	require.NoError(t, database.Exec("GRANT SELECT ON pipeline_live_status, pipeline_live_serving TO "+role).Error)

	check(Pipeline, func(repository *Repository) {
		installed, err := repository.Installed(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.True(t, installed)

		serving, err := repository.ServingEnabled(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.True(t, serving)

		horizon, err := repository.Horizon(t.Context(), "Zone 1")
		require.NoError(t, err)
		require.NotNil(t, horizon)
		assert.Equal(t, "2026-11-30", *horizon)

		days, err := repository.Days(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.Len(t, days, 3)
	})

	check(SetStory, func(repository *Repository) {
		horizon, err := repository.Horizon(t.Context(), "Zone 1")
		require.NoError(t, err)
		assert.Nil(t, horizon, "the sst ledger has no horizon")
	})
}

// zoneFixture stands in for the per-zone views of P3_038 / P3_043: the columns of the Zone 1 views plus zone, at most
// three days per zone, and one switch row per zone. Zone 1 differs from the Zone 1-only views on purpose.
const zoneFixture = `
CREATE TABLE fixture_zone_switch (zone text PRIMARY KEY, enabled boolean NOT NULL, horizon date);
INSERT INTO fixture_zone_switch VALUES ('Zone 1', true, '2026-11-01'), ('Zone 2', true, '2026-11-30'), ('Zone 3', false, '2026-10-31');
CREATE VIEW sst_live_serving_zone AS SELECT s.zone, s.enabled AS serving_enabled, s.horizon AS horizon_td FROM fixture_zone_switch s;
CREATE VIEW pipeline_live_serving_zone AS SELECT * FROM sst_live_serving_zone;
CREATE VIEW sst_live_status_zone AS
	SELECT d.*, 'Zone 2'::text AS zone FROM fixture_day d WHERE d.trading_day <= '2026-12-14'
	UNION ALL SELECT d.*, 'Zone 1'::text FROM fixture_day d WHERE d.trading_day = '2026-12-12';
CREATE VIEW pipeline_live_status_zone AS SELECT * FROM sst_live_status_zone;`

func TestRepositoryReadsOneZoneOfThePerZoneViews(t *testing.T) {
	t.Parallel()

	database := pgtest.Open(t, "zone_status_it")
	role := readOnlyRole(t, database)
	require.NoError(t, database.Exec(fixture).Error)
	require.NoError(t, database.Exec(pipelineFixture).Error)

	check := func(ledger Ledger, assertions func(repository *Repository)) {
		require.NoError(t, database.Transaction(func(tx *gorm.DB) error {
			if err := tx.Exec("SET LOCAL ROLE " + role).Error; err != nil {
				return err
			}

			assertions(New(tx, ledger))

			return nil
		}))
	}

	check(SetStory, func(repository *Repository) {
		installed, err := repository.Installed(t.Context(), "Zone 2")
		require.NoError(t, err)
		assert.False(t, installed, "the Zone 1 views alone do not serve another zone")
	})

	require.NoError(t, database.Exec(zoneFixture).Error)
	require.NoError(t, database.Exec("GRANT SELECT ON sst_live_status_zone, sst_live_serving_zone, "+
		"pipeline_live_status_zone, pipeline_live_serving_zone TO "+role).Error)

	for _, ledger := range []Ledger{SetStory, Pipeline} {
		check(ledger, func(repository *Repository) {
			installed, err := repository.Installed(t.Context(), "Zone 2")
			require.NoError(t, err)
			assert.True(t, installed)

			for name, want := range map[string]bool{"Zone 2": true, "Zone 3": false} {
				serving, err := repository.ServingEnabled(t.Context(), name)
				require.NoError(t, err)
				assert.Equal(t, want, serving, name)
			}

			days, err := repository.Days(t.Context(), "Zone 2")
			require.NoError(t, err)
			require.Len(t, days, 3)
			assert.Equal(t, []string{"2026-12-14", "2026-12-13", "2026-12-12"},
				[]string{days[0].TradingDay, days[1].TradingDay, days[2].TradingDay})

			none, err := repository.Days(t.Context(), "Zone 3")
			require.NoError(t, err)
			assert.Empty(t, none, "never the days of another zone")
		})
	}

	check(Pipeline, func(repository *Repository) {
		horizon, err := repository.Horizon(t.Context(), "Zone 2")
		require.NoError(t, err)
		require.NotNil(t, horizon)
		assert.Equal(t, "2026-11-30", *horizon)
	})
}
