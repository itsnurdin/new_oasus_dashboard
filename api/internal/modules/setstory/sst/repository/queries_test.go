package repository

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
)

var day = &service.Window{
	Start: time.Date(2026, 9, 7, 17, 0, 0, 0, time.UTC),
	End:   time.Date(2026, 9, 8, 17, 0, 0, 0, time.UTC),
}

func TestBuildRecordsWithoutFiltersReadsEverythingNewestFirst(t *testing.T) {
	t.Parallel()

	statement, args := buildRecords(service.RecordQuery{WithCreatedAt: true})

	assert.Empty(t, args)
	assert.Contains(t, statement, ", created_at FROM sst WHERE 1=1")
	assert.True(t, strings.HasSuffix(statement, "ORDER BY timestamp DESC, id DESC"), "KP-004 tie-break")
}

func TestBuildRecordsBindsEveryFilterAsAParameter(t *testing.T) {
	t.Parallel()

	statement, args := buildRecords(service.RecordQuery{Zone: "Zone 1'; --", Window: day, Pair: "fx-ethusd"})

	assert.NotContains(t, statement, "Zone 1", "values never enter the SQL text")
	assert.NotContains(t, statement, "created_at")
	assert.Contains(t, statement, "AND (zone = ? OR zone = '') AND timestamp >= ? AND timestamp < ? AND pair = ?")
	assert.Equal(t, []any{"Zone 1'; --", day.Start, day.End, "fx-ethusd"}, args)
}

func TestBuildRecordsGroupedOrder(t *testing.T) {
	t.Parallel()

	statement, _ := buildRecords(service.RecordQuery{Order: service.OrderByPairNewestFirst})
	assert.True(t, strings.HasSuffix(statement, "ORDER BY pair, timestamp DESC, id DESC"))
}

func TestBuildWinnerStatements(t *testing.T) {
	t.Parallel()

	heads, headArgs := buildWinnerHeads("Zone 1", day)
	assert.Contains(t, heads, "SELECT DISTINCT ON (pair)")
	assert.Contains(t, heads, "status IN ('eGVA', 'isoeGVA')")
	assert.True(t, strings.HasSuffix(heads, "ORDER BY pair, timestamp DESC"))
	assert.Equal(t, []any{"Zone 1", day.Start, day.End}, headArgs)

	children, childArgs := buildWinnerChildren("Zone 1", nil)
	assert.True(t, strings.HasSuffix(children, "ORDER BY pair, timestamp ASC"))
	assert.Equal(t, []any{"Zone 1"}, childArgs)
}

func TestToRecordDecodesTheGlossaryArray(t *testing.T) {
	t.Parallel()

	glossary := `["pass RTQ - {nonP-0SP.RTQ-3or3}",null]`
	record, err := toRecord(recordRow{ID: 1, GlossaryJSON: &glossary})
	require.NoError(t, err)
	require.Len(t, record.Glossary, 2)
	assert.Equal(t, "pass RTQ - {nonP-0SP.RTQ-3or3}", *record.Glossary[0])
	assert.Nil(t, record.Glossary[1])

	empty, err := toRecord(recordRow{ID: 2})
	require.NoError(t, err)
	assert.NotNil(t, empty.Glossary, "a NULL glossary is [] on the wire, never null")
	assert.Empty(t, empty.Glossary)

	broken := `{`
	_, err = toRecord(recordRow{ID: 3, GlossaryJSON: &broken})
	require.Error(t, err)
}
