package service

import (
	"time"

	// Embeds zoneinfo so the ET window maths never depends on the host (the binary also embeds it from cmd/server).
	_ "time/tzdata"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

const (
	// DefaultZone is the zone of a request that names none; its clock is the 17:00 ET trading day.
	DefaultZone = "Zone 1"
	// MaxSpanDays is the largest to minus from: 31 trading days, both ends included.
	MaxSpanDays = 30

	easternZone = "America/New_York"

	paramFrom = "from"
	paramTo   = "to"
	paramTF   = "tf"
	paramZone = "zone"

	detailInvalid = "Some values are invalid. Fix them and try again."
)

// Clock is the ET wall clock of one zone's trading day D: [D-1 DayStartHour:00 ET, D DayEndHour:00 ET). When the day
// starts later than it ends (Zone 2: 23 -> 17) the hours [DayEndHour, DayStartHour) are a dead window with no candle.
type Clock struct {
	DayStartHour int
	DayEndHour   int
}

// HasDeadWindow reports whether the zone has hours between one trading day's end and the next one's start.
func (c Clock) HasDeadWindow() bool { return c.DayStartHour != c.DayEndHour }

// zoneClocks is the compile-time table of the configured zones, keyed by the exact zone name. A zone that is not in
// the table has no clock and is rejected, never read with the Zone 1 hours.
var zoneClocks = map[string]Clock{
	DefaultZone: {DayStartHour: 17, DayEndHour: 17},
	"Zone 2":    {DayStartHour: 23, DayEndHour: 17},
}

// IsDefaultZone reports whether zone is the default: missing (empty) or exactly "Zone 1" (no trim, no case folding).
func IsDefaultZone(zone string) bool { return zone == "" || zone == DefaultZone }

// ClockOf returns the clock of zone; the empty name is the default zone, an unconfigured name has none.
func ClockOf(zone string) (Clock, bool) {
	if zone == "" {
		zone = DefaultZone
	}

	clock, ok := zoneClocks[zone]

	return clock, ok
}

// Window is WindowIn for the default zone: [from-1 17:00 ET, to 17:00 ET).
func Window(from, to time.Time) (start, end time.Time, err error) {
	return WindowIn(from, to, zoneClocks[DefaultZone])
}

// WindowIn turns the trading days from..to (inclusive, civil dates) into the half-open instant range
// [from-1 DayStartHour ET, to DayEndHour ET). The hours are read on the ET wall clock, so the Zone 1 window is 25 hours
// long on the fall-back day and 23 on the spring-forward day. to before from, or more than MaxSpanDays between them,
// is a 422 that names to. A zone with a dead window still spans it here; the repository drops the dead-window minutes.
func WindowIn(from, to time.Time, clock Clock) (start, end time.Time, err error) {
	if to.Before(from) {
		return time.Time{}, time.Time{}, invalidParam(paramTo, "must not be before from")
	}

	if to.Sub(from) > MaxSpanDays*24*time.Hour {
		return time.Time{}, time.Time{}, invalidParam(paramTo, "to minus from is at most 30 days (31 trading days)")
	}

	zone, err := time.LoadLocation(easternZone)
	if err != nil {
		return time.Time{}, time.Time{}, apperror.Internal(err)
	}

	start = time.Date(from.Year(), from.Month(), from.Day()-1, clock.DayStartHour, 0, 0, 0, zone).UTC()
	end = time.Date(to.Year(), to.Month(), to.Day(), clock.DayEndHour, 0, 0, 0, zone).UTC()

	return start, end, nil
}

func invalidParam(name, detail string) *apperror.Error {
	return apperror.Validation(detailInvalid, apperror.Param(name, detail))
}
