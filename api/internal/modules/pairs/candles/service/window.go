package service

import (
	"time"

	// Embeds zoneinfo so the ET window maths never depends on the host (the binary also embeds it from cmd/server).
	_ "time/tzdata"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

const (
	// dayStartHour is the ET hour a trading day starts: trading day D = [D-1 17:00 ET, D 17:00 ET).
	dayStartHour = 17
	// MaxSpanDays is the largest to minus from: 31 trading days, both ends included.
	MaxSpanDays = 30

	easternZone = "America/New_York"

	paramFrom = "from"
	paramTo   = "to"
	paramTF   = "tf"

	detailInvalid = "Some values are invalid. Fix them and try again."
)

// Window turns the trading days from..to (inclusive, civil dates) into the half-open instant range
// [from-1 17:00 ET, to 17:00 ET). The 17:00 is read on the ET wall clock, so the window is 25 hours long on the
// fall-back day and 23 on the spring-forward day. to before from, or more than MaxSpanDays between them, is a 422
// that names to.
func Window(from, to time.Time) (start, end time.Time, err error) {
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

	start = time.Date(from.Year(), from.Month(), from.Day()-1, dayStartHour, 0, 0, 0, zone).UTC()
	end = time.Date(to.Year(), to.Month(), to.Day(), dayStartHour, 0, 0, 0, zone).UTC()

	return start, end, nil
}

func invalidParam(name, detail string) *apperror.Error {
	return apperror.Validation(detailInvalid, apperror.Param(name, detail))
}
