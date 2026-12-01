//go:build integration

package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

// seedSST builds a throwaway schema with the 13-column sst table of the VM (before migration 081) and three rows.
func seedSST(t *testing.T) *gorm.DB {
	t.Helper()

	admin := pgtest.Open(t, "sst_maxcap_it")

	require.NoError(t, admin.Exec(`CREATE TABLE sst (
		id serial PRIMARY KEY, timestamp timestamptz, date date, pair text NOT NULL, type text, zone text, detection_zone text,
		status text, pips numeric, glossary text[], created_at timestamptz DEFAULT now(), aq_num numeric, aq_type text,
		action text, story_action text)`).Error)
	require.NoError(t, admin.Exec(`INSERT INTO sst (timestamp, date, pair, story_action, glossary) VALUES
		('2026-09-08T02:55:00Z', '2026-09-08', 'fx-ethusd', 'FrA1-nMR AC', ARRAY['pass RTQ - {nonP-0SP.RTQ-3or3}', '{MaxCap +4.5}']),
		('2026-09-08T03:10:00Z', '2026-09-08', 'fx-ethusd', 'regSVA', ARRAY[]::text[]),
		('2026-09-08T04:00:00Z', '2026-09-08', 'poly-ethusd', 'FrA1-nMR AC', ARRAY['{MaxCap +0.0}'])`).Error)

	return admin
}

func idsOf(t *testing.T, repository *Repository) int {
	t.Helper()

	records, err := repository.Records(t.Context(), service.RecordQuery{WithCreatedAt: true})
	require.NoError(t, err)

	return len(records)
}

func TestWithoutTheMaxCapColumnsTheRecordsCarryNoMaxCap(t *testing.T) {
	t.Parallel()

	admin := seedSST(t)
	repository := New(admin)

	records, err := repository.Records(t.Context(), service.RecordQuery{WithCreatedAt: true})
	require.NoError(t, err)
	require.Len(t, records, 3)

	for _, record := range records {
		assert.Nil(t, record.MaxCap, "a table without the columns: absent, so the v1 body is unchanged")
	}

	// The probe answer is kept: the migration applied later is picked up after a restart (a new Repository).
	require.NoError(t, admin.Exec("ALTER TABLE sst ADD COLUMN max_cap numeric NULL, ADD COLUMN max_cap_cum numeric NULL").Error)
	assert.Equal(t, 3, idsOf(t, repository))

	again, err := repository.Records(t.Context(), service.RecordQuery{})
	require.NoError(t, err)

	for _, record := range again {
		assert.Nil(t, record.MaxCap, "checked once at start")
	}
}

func TestWithTheMaxCapColumnsTheRecordsCarryNumberNullAndZero(t *testing.T) {
	t.Parallel()

	admin := seedSST(t)
	require.NoError(t, admin.Exec("ALTER TABLE sst ADD COLUMN max_cap numeric NULL, ADD COLUMN max_cap_cum numeric NULL").Error)
	require.NoError(t, admin.Exec("UPDATE sst SET max_cap = 4.5, max_cap_cum = 4.5 WHERE story_action = 'FrA1-nMR AC' AND pair = 'fx-ethusd'").Error)
	require.NoError(t, admin.Exec("UPDATE sst SET max_cap = 0, max_cap_cum = 4.5 WHERE pair = 'poly-ethusd'").Error)

	repository := New(admin)

	records, err := repository.Records(t.Context(), service.RecordQuery{WithCreatedAt: true, Pair: "fx-ethusd"})
	require.NoError(t, err)
	require.Len(t, records, 2)

	// ORDER BY timestamp DESC: the 03:10 regSVA row first (NULL), then the 02:55 FrA1 row (4.5).
	require.NotNil(t, records[0].MaxCap, "the column exists, the value is NULL")
	assert.Nil(t, records[0].MaxCap.Value)
	assert.Nil(t, records[0].MaxCap.Cumulative)

	require.NotNil(t, records[1].MaxCap)
	assert.InDelta(t, 4.5, *records[1].MaxCap.Value, 0)
	assert.InDelta(t, 4.5, *records[1].MaxCap.Cumulative, 0)

	zero, err := repository.Records(t.Context(), service.RecordQuery{Pair: "poly-ethusd"})
	require.NoError(t, err)
	require.Len(t, zero, 1)
	assert.InDelta(t, 0.0, *zero[0].MaxCap.Value, 0, "V = 0 is a number, not NULL")
}

func TestOneMaxCapColumnAloneCountsAsAbsent(t *testing.T) {
	t.Parallel()

	admin := seedSST(t)
	require.NoError(t, admin.Exec("ALTER TABLE sst ADD COLUMN max_cap numeric NULL").Error)

	records, err := New(admin).Records(t.Context(), service.RecordQuery{})
	require.NoError(t, err, "a half-migrated table must not break the v1 reads")

	for _, record := range records {
		assert.Nil(t, record.MaxCap)
	}
}
