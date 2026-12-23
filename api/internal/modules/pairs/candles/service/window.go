package service

import (
	"time"

	// Embeds zoneinfo so the ET window maths never depends on the host (the binary also embeds it from cmd/server).
	_ "time/tzdata"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

const (
	// DefaultZone is the zone of a request that names none; its clock is the 17:00 ET trading day.
	DefaultZone = zone.One
	// MaxSpanDays is the largest to minus from: 31 trading days, both ends included.
	MaxSpanDays = 30

	easternZone = "America/New_York"

	paramFrom = "from"
	paramTo   = "to"
	paramTF   = "tf"
	paramZone = "zone"

	detailInvalid = "Some values are invalid. Fix them and try again."
)

// IsDefaultZone reports whether name is the default: missing (empty) or exactly "Zone 1" (no trim, no case folding).
func IsDefaultZone(name string) bool { return zone.IsDefault(name) }

// ClockOf returns the clock of a zone from the zone table (D-56); the empty name is the default zone, an unconfigured
// name has none.
func ClockOf(name string) (zone.Zone, bool) { return zone.Of(name) }

// Window is WindowIn for the default zone: [from-1 17:00 ET, to 17:00 ET).
func Window(from, to time.Time) (start, end time.Time, err error) {
	clock, _ := zone.Of(DefaultZone)

	return WindowIn(from, to, clock)
}

// WindowIn turns the trading days from..to (inclusive, civil dates) into the half-open instant range from the start of
// day from to the end of day to of the zone. The hours are read on the ET wall clock, so a window over the fall-back is
// an hour longer and one over the spring forward an hour shorter. to before from, or more than MaxSpanDays between
// them, is a 422 that names to.
func WindowIn(from, to time.Time, clock zone.Zone) (start, end time.Time, err error) {
	if to.Before(from) {
		return time.Time{}, time.Time{}, invalidParam(paramTo, "must not be before from")
	}

	if to.Sub(from) > MaxSpanDays*24*time.Hour {
		return time.Time{}, time.Time{}, invalidParam(paramTo, "to minus from is at most 30 days (31 trading days)")
	}

	eastern, err := time.LoadLocation(easternZone)
	if err != nil {
		return time.Time{}, time.Time{}, apperror.Internal(err)
	}

	return clock.Start(from, eastern).UTC(), clock.End(to, eastern).UTC(), nil
}

func invalidParam(name, detail string) *apperror.Error {
	return apperror.Validation(detailInvalid, apperror.Param(name, detail))
}
