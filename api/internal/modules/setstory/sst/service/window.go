package service

import (
	"regexp"
	"strconv"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

// dayStartHour is the UTC hour a trading day starts: trading day D = [D-1 17:00Z, D 17:00Z), named "D-1 to D".
const dayStartHour = 17

const (
	paramDateFilter        = "date_filter"
	messageDateFilterShape = "must be a calendar date in the form YYYY-MM-DD"
	detailDateFilter       = "Some values are invalid. Fix them and try again."
)

// datePattern accepts what Python strptime("%Y-%m-%d") accepts: a four-digit year and a one- or two-digit month/day.
var datePattern = regexp.MustCompile(`^(\d{4})-(1[0-2]|0[1-9]|[1-9])-(3[01]|[12]\d|0[1-9]|[1-9])$`)

// Window is the half-open trading-day range [Start, End).
type Window struct {
	Start time.Time
	End   time.Time
}

// TradingWindow parses a date_filter and returns its trading-day window, or nil for an empty filter (no filter, as in
// v1). A malformed date is a 422 here; the FastAPI answered 200 with success:false.
func TradingWindow(dateFilter string) (*Window, error) {
	if dateFilter == "" {
		return nil, nil //nolint:nilnil // an empty filter is a valid "no window"
	}

	parts := datePattern.FindStringSubmatch(dateFilter)
	if parts == nil {
		return nil, invalidDate()
	}

	year, _ := strconv.Atoi(parts[1])
	month, _ := strconv.Atoi(parts[2])
	day, _ := strconv.Atoi(parts[3])

	end := time.Date(year, time.Month(month), day, dayStartHour, 0, 0, 0, time.UTC)
	if end.Day() != day || int(end.Month()) != month {
		return nil, invalidDate()
	}

	return &Window{Start: end.AddDate(0, 0, -1), End: end}, nil
}

func invalidDate() *apperror.Error {
	return apperror.Validation(detailDateFilter, apperror.Param(paramDateFilter, messageDateFilterShape))
}
