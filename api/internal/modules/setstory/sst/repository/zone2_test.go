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

// M3: dates are scoped by zone with the same predicate as the rows; the zone is a bound value.
func TestDatesStatementFiltersByZoneAndBindsIt(t *testing.T) {
	t.Parallel()

	statement, args := buildDates("Zone 2")

	assert.Equal(t, "SELECT DISTINCT date FROM sst WHERE (zone = ? OR zone = '') ORDER BY date DESC", statement)
	assert.NotContains(t, statement, "Zone 2")
	assert.Equal(t, []any{"Zone 2"}, args)
}
