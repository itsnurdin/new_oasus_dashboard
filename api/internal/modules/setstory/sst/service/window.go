package service

import (
	"regexp"
	"strconv"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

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

// TradingWindow parses a date_filter and returns the trading day of zoneName on the stored ET wall clock (written as
// UTC): Zone 1 [D-1 17:00, D 17:00), Zone 2 [D-1 23:00, D 23:00), Zone 3 [D 05:00, D+1 05:00) (D-56). An unknown zone
// keeps the v1 window: it selects only the legacy rows of the empty zone, which are Zone 1 rows. An empty filter is nil
// (no filter, as in v1). A malformed date is a 422 here; the FastAPI answered 200 with success:false.
func TradingWindow(zoneName, dateFilter string) (*Window, error) {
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

	date := time.Date(year, time.Month(month), day, 0, 0, 0, 0, time.UTC)
	if date.Day() != day || int(date.Month()) != month {
		return nil, invalidDate()
	}

	clock, known := zone.Of(zoneName)
	if !known {
		clock, _ = zone.Of(DefaultZone)
	}

	return &Window{Start: clock.Start(date, time.UTC), End: clock.End(date, time.UTC)}, nil
}

func invalidDate() *apperror.Error {
	return apperror.Validation(detailDateFilter, apperror.Param(paramDateFilter, messageDateFilterShape))
}
