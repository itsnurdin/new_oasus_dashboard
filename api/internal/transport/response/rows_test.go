package response

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

func TestResultObjectWritesLikeJsonableEncoder(t *testing.T) {
	t.Parallel()

	at := time.Date(2026, 11, 26, 8, 21, 0, 0, time.UTC)
	row := postgres.Row{
		{Name: "time", Value: "2026-11-26 08:21:00"},
		{Name: "mr", Value: "2"},
		{Name: "aqnum", Value: 3.0},
		{Name: "aqgtatype", Value: nil},
		{Name: "n1", Value: postgres.Numeric("7")},
		{Name: "n2", Value: postgres.Numeric("7.50")},
		{Name: "ts", Value: postgres.Timestamp{Time: at}},
		{Name: "tz", Value: postgres.Timestamp{Time: at, Zoned: true}},
		{Name: "d", Value: postgres.Date{Time: at}},
		{Name: "count", Value: int64(4)},
	}

	body, err := Marshal(ResultObject(row))
	require.NoError(t, err)
	assert.Equal(t, `{"time":"2026-11-26 08:21:00","mr":"2","aqnum":3.0,"aqgtatype":null,"n1":7,"n2":7.5,`+
		`"ts":"2026-11-26T08:21:00","tz":"2026-11-26T08:21:00+00:00","d":"2026-11-26","count":4}`, string(body))
}
