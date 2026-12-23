//go:build integration

package repository

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
)

// D-56 on a real timestamptz column: the stored ET wall clock decides the trading day of each zone.
func TestZoneDatesAndWindowsOnARealTable(t *testing.T) {
	t.Parallel()

	admin := seedSST(t)
	require.NoError(t, admin.Exec(`DELETE FROM sst`).Error)

	for _, zoneName := range []string{"Zone 1", "Zone 2", "Zone 3"} {
		require.NoError(t, admin.Exec(`INSERT INTO sst (timestamp, date, pair, zone) VALUES
			('2026-09-08T04:59:00Z', '2026-09-08', 'fx-ethusd', ?),
			('2026-09-08T23:00:00Z', '2026-09-08', 'fx-ethusd', ?)`, zoneName, zoneName).Error)
	}

	sets := New(admin)
	days := func(zoneName string) []string {
		dates, err := sets.Dates(t.Context(), zoneName)
		require.NoError(t, err)

		out := []string{}
		for _, date := range dates {
			out = append(out, date.Format(time.DateOnly))
		}

		return out
	}

	assert.Equal(t, []string{"2026-09-08"}, days("Zone 1"), "the stored date column, as before")
	assert.Equal(t, []string{"2026-09-09", "2026-09-08"}, days("Zone 2"))
	assert.Equal(t, []string{"2026-09-08", "2026-09-07"}, days("Zone 3"))

	for zoneName, want := range map[string]int{"Zone 2": 1, "Zone 3": 1} {
		window, err := service.TradingWindow(zoneName, "2026-09-08")
		require.NoError(t, err)

		records, err := sets.Records(t.Context(), service.RecordQuery{Zone: zoneName, Window: window})
		require.NoError(t, err)
		assert.Len(t, records, want, zoneName)
	}
}
