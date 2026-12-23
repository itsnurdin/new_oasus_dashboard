// Package zone is the one table of the trading zones (D-56). Each zone is the 24 h Zone 1 day moved by its offset on
// the ET wall clock, so no minute is outside a trading day: Zone 1 D = [D-1 17:00, D 17:00), Zone 2 D =
// [D-1 23:00, D 23:00), Zone 3 D = [D 05:00, D+1 05:00).
package zone

import (
	"slices"
	"time"
)

// Zone names as stored, exact text.
const (
	One   = "Zone 1"
	Two   = "Zone 2"
	Three = "Zone 3"
)

// zone1StartHours is how long before midnight of D the Zone 1 day D starts.
const zone1StartHours = 7

// Zone is one row of the table: the offset from Zone 1 and the ET wall hours its day starts and ends (exclusive).
type Zone struct {
	Name         string
	OffsetHours  int
	DayStartHour int
	DayEndHour   int
}

var table = []Zone{
	{Name: One, OffsetHours: 0, DayStartHour: 17, DayEndHour: 17},
	{Name: Two, OffsetHours: 6, DayStartHour: 23, DayEndHour: 23},
	{Name: Three, OffsetHours: 12, DayStartHour: 5, DayEndHour: 5},
}

// All returns the zones in order; the caller owns the copy.
func All() []Zone { return slices.Clone(table) }

// Of returns the zone of name (exact text, no trim, no case folding); the empty name is Zone 1. An unknown name has no
// zone, never the Zone 1 clock.
func Of(name string) (Zone, bool) {
	if name == "" {
		name = One
	}

	position := slices.IndexFunc(table, func(z Zone) bool { return z.Name == name })
	if position < 0 {
		return Zone{}, false
	}

	return table[position], true
}

// IsDefault reports whether name is the default zone: missing (empty) or exactly "Zone 1".
func IsDefault(name string) bool { return name == "" || name == One }

// DayShiftHours is the hours added to an ET wall clock so that its date is the trading day: 7 - offset.
func (z Zone) DayShiftHours() int { return zone1StartHours - z.OffsetHours }

// Start is the first instant of the trading day of date (only its civil date is read) on the wall clock of location.
func (z Zone) Start(date time.Time, location *time.Location) time.Time {
	return time.Date(date.Year(), date.Month(), date.Day(), -z.DayShiftHours(), 0, 0, 0, location)
}

// End is the first instant after trading day day: the Start of the next day.
func (z Zone) End(day time.Time, location *time.Location) time.Time {
	return z.Start(day.AddDate(0, 0, 1), location)
}

// TradingDay names the trading day of wall, an ET wall clock value carried as if it were UTC.
func (z Zone) TradingDay(wall time.Time) string {
	return wall.Add(time.Duration(z.DayShiftHours()) * time.Hour).Format(time.DateOnly)
}
