package repository

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

func TestBuildCandlesBindsEveryValueAsAParameter(t *testing.T) {
	t.Parallel()

	start := time.Date(2026, 9, 7, 21, 0, 0, 0, time.UTC)
	end := time.Date(2026, 9, 8, 21, 0, 0, 0, time.UTC)

	statement, args := buildCandles(service.Query{Chart: "peth'; --", TF: 60, Start: start, End: end})

	assert.NotContains(t, statement, "peth", "the chart never enters the SQL text")
	assert.Contains(t, statement, "WHERE chart = ? AND ts >= ? AND ts < ?")
	assert.Equal(t, []any{60, "peth'; --", start, end}, args)
}

func TestBuildCandlesAnchorsBucketsAt1700OnTheETClock(t *testing.T) {
	t.Parallel()

	statement, _ := buildCandles(service.Query{})

	assert.Contains(t, statement, "date_bin(make_interval(mins => ?), ts AT TIME ZONE 'America/New_York', TIMESTAMP '2000-01-01 17:00:00')")
	assert.Contains(t, statement, "(array_agg(open ORDER BY ts ASC))[1]", "first open")
	assert.Contains(t, statement, "(array_agg(close ORDER BY ts DESC))[1]", "last close")
	assert.Contains(t, statement, "max(high)")
	assert.Contains(t, statement, "min(low)")
	assert.Contains(t, statement, "sum(volume)", "sum is NULL when every minute volume is NULL")
	assert.True(t, strings.HasSuffix(statement, "ORDER BY bucket ASC"))
}

func TestStatementsReadOnlyTheCandlesTable(t *testing.T) {
	t.Parallel()

	for _, statement := range []string{sqlAvailable, sqlCandles, sqlBounds} {
		upper := strings.ToUpper(statement)
		assert.True(t, strings.HasPrefix(upper, "SELECT "), statement)

		for _, write := range []string{"INSERT ", "UPDATE ", "DELETE ", "DROP ", "TRUNCATE ", "ALTER ", "CREATE "} {
			assert.NotContains(t, upper, write)
		}
	}
}
