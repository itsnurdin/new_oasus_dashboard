package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
)

// "Zone 2" is a bound value like any other: it never enters the SQL text, and the v1 `OR zone = ”` leak stays.
func TestBuildRecordsBindsZone2AsAParameter(t *testing.T) {
	t.Parallel()

	statement, args := buildRecords(service.RecordQuery{Zone: "Zone 2", Window: day})

	assert.NotContains(t, statement, "Zone 2")
	assert.Contains(t, statement, "AND (zone = ? OR zone = '') AND timestamp >= ? AND timestamp < ?")
	assert.Equal(t, []any{"Zone 2", day.Start, day.End}, args)
}

func TestBuildWinnerStatementsBindZone2(t *testing.T) {
	t.Parallel()

	heads, headArgs := buildWinnerHeads("Zone 2", day)
	assert.NotContains(t, heads, "Zone 2")
	assert.Equal(t, []any{"Zone 2", day.Start, day.End}, headArgs)

	children, childArgs := buildWinnerChildren("Zone 2", nil)
	assert.NotContains(t, children, "Zone 2")
	assert.Equal(t, []any{"Zone 2"}, childArgs)
}

// D-56: Zone 2 and 3 list trading days of the stored ET wall clock; every value is bound.
func TestBuildDatesOfAShiftedZoneListsTradingDays(t *testing.T) {
	t.Parallel()

	for zone, hours := range map[string]int{"Zone 2": 1, "Zone 3": -5} {
		statement, args := buildDates(zone)

		assert.Equal(t, "SELECT DISTINCT (timestamp AT TIME ZONE 'UTC' + make_interval(hours => ?))::date AS date "+
			"FROM sst WHERE (zone = ? OR zone = '') AND timestamp IS NOT NULL ORDER BY date DESC", statement, zone)
		assert.Equal(t, []any{hours, zone}, args, zone)
	}
}

func TestBuildDatesOfZone1AndOfAnUnknownZoneIsTheV1Text(t *testing.T) {
	t.Parallel()

	for _, zone := range []string{"Zone 1", "Zone 9", "zone 2"} {
		statement, args := buildDates(zone)

		assert.Equal(t, "SELECT DISTINCT date FROM sst WHERE (zone = ? OR zone = '') ORDER BY date DESC", statement, zone)
		assert.Equal(t, []any{zone}, args, zone)
	}
}
