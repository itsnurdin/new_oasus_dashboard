package zone

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"
	"time"

	_ "time/tzdata"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// D-56, D-62: one table for the eight 24 h zones; day start and day end are the offset read on the ET wall clock.
func TestTableIsTheOperatorZoneTable(t *testing.T) {
	t.Parallel()

	assert.Equal(t, []Zone{
		{Name: "Zone 0", OffsetHours: -6, DayStartHour: 11, DayEndHour: 11},
		{Name: "Zone 0.5", OffsetHours: -3, DayStartHour: 14, DayEndHour: 14},
		{Name: "Zone 1", OffsetHours: 0, DayStartHour: 17, DayEndHour: 17},
		{Name: "Zone 1.5", OffsetHours: 3, DayStartHour: 20, DayEndHour: 20},
		{Name: "Zone 2", OffsetHours: 6, DayStartHour: 23, DayEndHour: 23},
		{Name: "Zone 2.5", OffsetHours: 9, DayStartHour: 2, DayEndHour: 2},
		{Name: "Zone 3", OffsetHours: 12, DayStartHour: 5, DayEndHour: 5},
		{Name: "Zone 3.5", OffsetHours: 15, DayStartHour: 8, DayEndHour: 8},
	}, All())
}

// testdata/zones_v1.json is a byte-identical copy of the frozen zone fixture shared by the OASUS repositories.
func TestTableMatchesTheSharedZoneFixture(t *testing.T) {
	t.Parallel()

	raw, err := os.ReadFile("testdata/zones_v1.json")
	require.NoError(t, err)

	var fixture struct {
		Zones []struct {
			Name     string `json:"name"`
			Offset   int    `json:"offset_hours"`
			DayStart string `json:"day_start"`
			Shift    int    `json:"trading_day_shift_hours"`
		} `json:"zones"`
	}

	require.NoError(t, json.Unmarshal(raw, &fixture))
	require.Len(t, All(), len(fixture.Zones))

	for position, want := range fixture.Zones {
		got := All()[position]
		assert.Equal(t, want.Name, got.Name)
		assert.Equal(t, want.Offset, got.OffsetHours, want.Name)
		assert.Equal(t, want.DayStart, fmt.Sprintf("%02d:00", got.DayStartHour), want.Name)
		assert.Equal(t, want.DayStart, fmt.Sprintf("%02d:00", got.DayEndHour), want.Name)
		assert.Equal(t, want.Shift, got.DayShiftHours(), want.Name)
	}
}

func TestNamesListsEveryZoneInOrder(t *testing.T) {
	t.Parallel()

	assert.Equal(t, []string{
		"Zone 0", "Zone 0.5", "Zone 1", "Zone 1.5", "Zone 2", "Zone 2.5", "Zone 3", "Zone 3.5",
	}, Names())
}

func TestOfIsExactAndTheEmptyNameIsZone1(t *testing.T) {
	t.Parallel()

	for name, want := range map[string]string{"": One, One: One, Two: Two, Three: Three} {
		got, ok := Of(name)
		require.True(t, ok, name)
		assert.Equal(t, want, got.Name, name)
	}

	for _, unknown := range []string{"zone 1", " Zone 1", "Zone 1 ", "Zone 4", "Zone 1.0", "Zone 1.50", "x"} {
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
		Zero:      {"2026-09-07 11:00:00", "2026-09-08 11:00:00"},
		Half:      {"2026-09-07 14:00:00", "2026-09-08 14:00:00"},
		One:       {"2026-09-07 17:00:00", "2026-09-08 17:00:00"},
		OneHalf:   {"2026-09-07 20:00:00", "2026-09-08 20:00:00"},
		Two:       {"2026-09-07 23:00:00", "2026-09-08 23:00:00"},
		TwoHalf:   {"2026-09-08 02:00:00", "2026-09-09 02:00:00"},
		Three:     {"2026-09-08 05:00:00", "2026-09-09 05:00:00"},
		ThreeHalf: {"2026-09-08 08:00:00", "2026-09-09 08:00:00"},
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

// Every minute of the DST weeks (autumn 2026, spring 2027) lies in exactly the day its wall clock names, in every zone.
func TestEveryMinuteOfTheDSTWeeksBelongsToOneTradingDay(t *testing.T) {
	t.Parallel()

	eastern, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)

	for _, from := range []time.Time{
		time.Date(2026, 10, 29, 0, 0, 0, 0, time.UTC),
		time.Date(2027, 3, 11, 0, 0, 0, 0, time.UTC),
	} {
		for _, clock := range All() {
			for at := from; at.Before(from.AddDate(0, 0, 6)); at = at.Add(time.Minute) {
				local := at.In(eastern)
				wall := time.Date(local.Year(), local.Month(), local.Day(), local.Hour(), local.Minute(), 0, 0, time.UTC)
				day, err := time.Parse(time.DateOnly, clock.TradingDay(wall))
				require.NoError(t, err)

				if at.Before(clock.Start(day, eastern)) || !at.Before(clock.End(day, eastern)) {
					t.Fatalf("%s: %s outside its day %s", clock.Name, local, day.Format(time.DateOnly))
				}
			}
		}
	}
}

// 02:00 does not exist on 2027-03-14: the Zone 2.5 day starts at the first instant that does, 03:00 EDT.
func TestADayStartInTheMissingHourIsTheFirstExistingInstant(t *testing.T) {
	t.Parallel()

	eastern, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)

	clock, ok := Of(TwoHalf)
	require.True(t, ok)

	before := time.Date(2027, 3, 13, 0, 0, 0, 0, time.UTC)
	spring := before.AddDate(0, 0, 1)

	assert.Equal(t, "2027-03-14T07:00:00Z", clock.Start(spring, eastern).UTC().Format(time.RFC3339), "03:00 EDT")
	assert.InEpsilon(t, 1440, clock.End(before, eastern).Sub(clock.Start(before, eastern)).Minutes(), 1e-9)
	assert.InEpsilon(t, 1380, clock.End(spring, eastern).Sub(clock.Start(spring, eastern)).Minutes(), 1e-9)
}
