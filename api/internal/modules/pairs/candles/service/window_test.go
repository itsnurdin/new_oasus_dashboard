package service

import (
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

func date(t *testing.T, value string) time.Time {
	t.Helper()

	parsed, err := time.Parse(time.DateOnly, value)
	require.NoError(t, err)

	return parsed
}

func instant(t *testing.T, value string) time.Time {
	t.Helper()

	parsed, err := time.Parse(time.RFC3339, value)
	require.NoError(t, err)

	return parsed.UTC()
}

// The window of trading day D is [D-1 17:00 ET, D 17:00 ET), counted on the ET wall clock.
func TestWindowIsFromPreviousDay1700ToDay1700ET(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-09-08"), date(t, "2026-09-08"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-09-07T21:00:00Z"), start, "7 Sep 17:00 EDT")
	assert.Equal(t, instant(t, "2026-09-08T21:00:00Z"), end, "8 Sep 17:00 EDT")
}

func TestWindowSpansSeveralTradingDays(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-09-02"), date(t, "2026-09-04"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-09-01T21:00:00Z"), start)
	assert.Equal(t, instant(t, "2026-09-04T21:00:00Z"), end)
}

// 2026-11-01 is the fall-back day: 17:00 on 31 Oct is EDT (UTC-4) and 17:00 on 1 Nov is EST (UTC-5), 25 hours apart.
func TestWindowOnTheFallBackDayIs25HoursLong(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-11-01"), date(t, "2026-11-01"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-10-31T21:00:00Z"), start, "31 Oct 17:00 EDT")
	assert.Equal(t, instant(t, "2026-11-01T22:00:00Z"), end, "1 Nov 17:00 EST")
	assert.Equal(t, 25*time.Hour, end.Sub(start))
}

// November 2026 runs on EST (UTC-5) after the 1 Nov fall-back: 17:00 ET is 22:00Z, never 21:00Z. TD 11-02 is the first
// Nov trading day of the archive (cold start, D50): [1 Nov 17:00 EST, 2 Nov 17:00 EST) = [2026-11-01 22:00Z, 2026-11-02 22:00Z).
func TestWindowOfTD1102StartsAt2200ZBecauseETIsEST(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-11-02"), date(t, "2026-11-02"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-11-01T22:00:00Z"), start, "1 Nov 17:00 EST")
	assert.Equal(t, instant(t, "2026-11-02T22:00:00Z"), end, "2 Nov 17:00 EST")
	assert.Equal(t, 24*time.Hour, end.Sub(start), "a clean 1440-minute day, no repeated hour")
}

// The Nov archive window TD 11-02..TD 11-30: 29 trading days of 24 h, 2026-11-01 22:00Z .. 2026-11-30 22:00Z.
func TestWindowOfTheNovemberArchiveIs29EstDays(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-11-02"), date(t, "2026-11-30"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-11-01T22:00:00Z"), start)
	assert.Equal(t, instant(t, "2026-11-30T22:00:00Z"), end)
	assert.Equal(t, 29*24*time.Hour, end.Sub(start), "29 x 1440 = 41760 minutes")
}

// Half-open in November: 21:59Z is 16:59 EST (last minute of the day), 22:00Z is 17:00 EST (next trading day).
func TestWindowBoundariesAreHalfOpenInNovember(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-11-02"), date(t, "2026-11-02"))
	require.NoError(t, err)

	inWindow := func(at time.Time) bool { return !at.Before(start) && at.Before(end) }

	assert.False(t, inWindow(instant(t, "2026-11-01T21:59:00Z")), "1 Nov 16:59 EST is TD 11-01 (before the archive)")
	assert.True(t, inWindow(instant(t, "2026-11-01T22:00:00Z")), "1 Nov 17:00 EST opens TD 11-02")
	assert.True(t, inWindow(instant(t, "2026-11-02T21:59:00Z")), "2 Nov 16:59 EST is the last minute")
	assert.False(t, inWindow(instant(t, "2026-11-02T22:00:00Z")), "2 Nov 17:00 EST opens TD 11-03")
	assert.False(t, inWindow(instant(t, "2026-11-01T21:00:00Z")), "21:00Z is 16:00 EST, not an October-style 17:00 boundary")
}

// The Nov archive window is a valid request: 28 days between from and to, inside MaxSpanDays.
func TestWindowAcceptsTheWholeNovemberArchiveInOneRequest(t *testing.T) {
	t.Parallel()

	_, _, err := Window(date(t, "2026-11-02"), date(t, "2026-11-30"))
	require.NoError(t, err)
}

// 2026-03-08 is the spring-forward day: 7 Mar 17:00 is EST, 8 Mar 17:00 is EDT, 23 hours apart.
func TestWindowOnTheSpringForwardDayIs23HoursLong(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-03-08"), date(t, "2026-03-08"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-03-07T22:00:00Z"), start, "7 Mar 17:00 EST")
	assert.Equal(t, instant(t, "2026-03-08T21:00:00Z"), end, "8 Mar 17:00 EDT")
	assert.Equal(t, 23*time.Hour, end.Sub(start))
}

// Half-open: 16:59:00 ET of D belongs to D, 17:00:00 ET of D belongs to D+1; the opening minute 17:00 of D-1 is in.
func TestWindowBoundariesAreHalfOpen(t *testing.T) {
	t.Parallel()

	start, end, err := Window(date(t, "2026-09-08"), date(t, "2026-09-08"))
	require.NoError(t, err)

	inWindow := func(at time.Time) bool { return !at.Before(start) && at.Before(end) }

	assert.False(t, inWindow(instant(t, "2026-09-07T20:59:00Z")), "7 Sep 16:59 ET is the previous trading day")
	assert.True(t, inWindow(instant(t, "2026-09-07T21:00:00Z")), "7 Sep 17:00 ET opens the day")
	assert.True(t, inWindow(instant(t, "2026-09-08T20:59:00Z")), "8 Sep 16:59 ET is the last minute")
	assert.False(t, inWindow(instant(t, "2026-09-08T21:00:00Z")), "8 Sep 17:00 ET opens the next day")
}

func TestWindowAccepts31TradingDaysAndRejects32(t *testing.T) {
	t.Parallel()

	_, _, err := Window(date(t, "2026-09-01"), date(t, "2026-10-01"))
	require.NoError(t, err, "to minus from = 30 days = 31 trading days")

	_, _, err = Window(date(t, "2026-09-01"), date(t, "2026-10-02"))
	require.Error(t, err)
	assert.Equal(t, "to", violatedParameter(t, err))
	assert.Equal(t, apperror.KindValidation, apperror.KindOf(err))
}

func TestWindowRejectsToBeforeFrom(t *testing.T) {
	t.Parallel()

	_, _, err := Window(date(t, "2026-09-09"), date(t, "2026-09-08"))
	require.Error(t, err)
	assert.Equal(t, "to", violatedParameter(t, err))
}

func violatedParameter(t *testing.T, err error) string {
	t.Helper()

	appErr, ok := errors.AsType[*apperror.Error](err)
	require.True(t, ok)
	require.Len(t, appErr.Violations(), 1)

	member, name := appErr.Violations()[0].Locator()
	require.Equal(t, "parameter", member)

	return name
}

func clockOf(t *testing.T, name string) zone.Zone {
	t.Helper()

	clock, ok := ClockOf(name)
	require.True(t, ok, name)

	return clock
}

// Zone 1 through the zone-aware entry point is byte-identical to Window.
func TestWindowInZone1IsTheLegacyWindow(t *testing.T) {
	t.Parallel()

	wantStart, wantEnd, err := Window(date(t, "2026-11-01"), date(t, "2026-11-03"))
	require.NoError(t, err)

	start, end, err := WindowIn(date(t, "2026-11-01"), date(t, "2026-11-03"), clockOf(t, "Zone 1"))
	require.NoError(t, err)

	assert.Equal(t, wantStart, start)
	assert.Equal(t, wantEnd, end)
}

// D-56: Zone 2 trading day D = [D-1 23:00 ET, D 23:00 ET): 8 Sep opens 7 Sep 23:00 EDT (03:00Z) and ends 8 Sep 23:00 EDT.
func TestWindowInZone2OpensAt2300OfThePreviousDay(t *testing.T) {
	t.Parallel()

	start, end, err := WindowIn(date(t, "2026-09-08"), date(t, "2026-09-08"), clockOf(t, "Zone 2"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-09-08T03:00:00Z"), start, "7 Sep 23:00 EDT")
	assert.Equal(t, instant(t, "2026-09-09T03:00:00Z"), end, "D-56: 8 Sep 23:00 EDT")
	assert.Equal(t, 24*time.Hour, end.Sub(start))
}

// The wall clock decides, not a fixed offset: 11-02 runs on EST, so 23:00 on 1 Nov is 04:00Z.
func TestWindowInZone2ReadsTheETWallClockInNovember(t *testing.T) {
	t.Parallel()

	start, end, err := WindowIn(date(t, "2026-11-02"), date(t, "2026-11-02"), clockOf(t, "Zone 2"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-11-02T04:00:00Z"), start, "1 Nov 23:00 EST")
	assert.Equal(t, instant(t, "2026-11-03T04:00:00Z"), end, "D-56: 2 Nov 23:00 EST")
}

// D-56: Zone 3 trading day D = [D 05:00 ET, D+1 05:00 ET).
func TestWindowInZone3IsTheShiftedDay(t *testing.T) {
	t.Parallel()

	start, end, err := WindowIn(date(t, "2026-09-08"), date(t, "2026-09-09"), clockOf(t, "Zone 3"))
	require.NoError(t, err)

	assert.Equal(t, instant(t, "2026-09-08T09:00:00Z"), start, "8 Sep 05:00 EDT")
	assert.Equal(t, instant(t, "2026-09-10T09:00:00Z"), end, "10 Sep 05:00 EDT")
}

func TestWindowInKeepsTheSpanAndOrderRules(t *testing.T) {
	t.Parallel()

	_, _, err := WindowIn(date(t, "2026-09-08"), date(t, "2026-09-07"), clockOf(t, "Zone 2"))
	require.Error(t, err)
	assert.Equal(t, "to", violatedParameter(t, err))

	_, _, err = WindowIn(date(t, "2026-09-01"), date(t, "2026-10-02"), clockOf(t, "Zone 2"))
	require.Error(t, err)
	assert.Equal(t, "to", violatedParameter(t, err))
}

// D-56: the clocks are the shared zone table; an unconfigured name has none.
func TestClockOfReadsTheZoneTable(t *testing.T) {
	t.Parallel()

	for name, hour := range map[string]int{"Zone 1": 17, "Zone 2": 23, "Zone 3": 5} {
		assert.Equal(t, hour, clockOf(t, name).DayStartHour, name)
		assert.Equal(t, hour, clockOf(t, name).DayEndHour, name)
	}

	for _, unknown := range []string{"Zone 4", "zone 1", " Zone 1", "Zone 1 ", "Zone 9", "x"} {
		_, ok := ClockOf(unknown)
		assert.False(t, ok, "verbatim: %q", unknown)
	}

	assert.True(t, IsDefaultZone(""))
	assert.True(t, IsDefaultZone("Zone 1"))
	assert.False(t, IsDefaultZone("Zone 2"))
	assert.False(t, IsDefaultZone("zone 1"))
}
