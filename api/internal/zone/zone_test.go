package zone

import (
	"testing"
	"time"

	_ "time/tzdata"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// D-56: one table for the three 24 h zones; day start and day end are the offset read on the ET wall clock.
func TestTableIsTheOperatorZoneTable(t *testing.T) {
	t.Parallel()

	assert.Equal(t, []Zone{
		{Name: "Zone 1", OffsetHours: 0, DayStartHour: 17, DayEndHour: 17},
		{Name: "Zone 2", OffsetHours: 6, DayStartHour: 23, DayEndHour: 23},
		{Name: "Zone 3", OffsetHours: 12, DayStartHour: 5, DayEndHour: 5},
	}, All())
}

func TestOfIsExactAndTheEmptyNameIsZone1(t *testing.T) {
	t.Parallel()

	for name, want := range map[string]string{"": One, One: One, Two: Two, Three: Three} {
		got, ok := Of(name)
		require.True(t, ok, name)
		assert.Equal(t, want, got.Name, name)
	}

	for _, unknown := range []string{"zone 1", " Zone 1", "Zone 1 ", "Zone 4", "x"} {
		_, ok := Of(unknown)
		assert.False(t, ok, "verbatim: %q", unknown)
	}

	assert.True(t, IsDefault(""))
	assert.True(t, IsDefault(One))
	assert.False(t, IsDefault(Two))
	assert.False(t, IsDefault("zone 1"))
}

func TestDayBoundsOnTheWallClock(t *testing.T) {
	t.Parallel()

	day := time.Date(2026, 9, 8, 0, 0, 0, 0, time.UTC)
	want := map[string][2]string{
		One:   {"2026-09-07 17:00:00", "2026-09-08 17:00:00"},
		Two:   {"2026-09-07 23:00:00", "2026-09-08 23:00:00"},
		Three: {"2026-09-08 05:00:00", "2026-09-09 05:00:00"},
	}

	for _, clock := range All() {
		start, end := clock.Start(day, time.UTC), clock.End(day, time.UTC)

		got := [2]string{start.Format(time.DateTime), end.Format(time.DateTime)}
		assert.Equal(t, want[clock.Name], got, clock.Name)
		assert.Equal(t, clock.DayStartHour, start.Hour(), clock.Name)
		assert.Equal(t, clock.DayEndHour, end.Hour(), clock.Name)
	}
}

// No dead window: every wall minute belongs to exactly one trading day, the one whose [start, end) holds it.
func TestEveryMinuteBelongsToOneTradingDay(t *testing.T) {
	t.Parallel()

	from := time.Date(2026, 9, 7, 0, 0, 0, 0, time.UTC)

	for _, clock := range All() {
		for at := from; at.Before(from.AddDate(0, 0, 2)); at = at.Add(time.Minute) {
			day, err := time.Parse(time.DateOnly, clock.TradingDay(at))
			require.NoError(t, err)

			inside := !at.Before(clock.Start(day, time.UTC)) && at.Before(clock.End(day, time.UTC))
			require.True(t, inside, "%s: %s named %s", clock.Name, at, day)
		}
	}
}

func TestDayBoundsFollowTheWallClockAcrossDST(t *testing.T) {
	t.Parallel()

	eastern, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)

	three, _ := Of(Three)
	day := time.Date(2026, 10, 31, 0, 0, 0, 0, time.UTC)

	assert.Equal(t, "2026-10-31T09:00:00Z", three.Start(day, eastern).UTC().Format(time.RFC3339), "05:00 EDT")
	assert.Equal(t, "2026-11-01T10:00:00Z", three.End(day, eastern).UTC().Format(time.RFC3339), "05:00 EST")
}
