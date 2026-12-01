package service

import (
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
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
