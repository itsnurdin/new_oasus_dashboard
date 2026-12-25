// Package zone is the one table of the trading zones (D-56, D-62). Each zone is the 24 h Zone 1 day moved by its offset
// on the ET wall clock, so no minute is outside a trading day: a day starts at 17:00 + offset and lasts until the same
// wall hour of the next calendar day.
package zone

import (
	"slices"
	"time"
)

// Zone names as stored, exact text.
const (
	Zero      = "Zone 0"
	Half      = "Zone 0.5"
	One       = "Zone 1"
	OneHalf   = "Zone 1.5"
	Two       = "Zone 2"
	TwoHalf   = "Zone 2.5"
	Three     = "Zone 3"
	ThreeHalf = "Zone 3.5"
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
	{Name: Zero, OffsetHours: -6, DayStartHour: 11, DayEndHour: 11},
	{Name: Half, OffsetHours: -3, DayStartHour: 14, DayEndHour: 14},
	{Name: One, OffsetHours: 0, DayStartHour: 17, DayEndHour: 17},
	{Name: OneHalf, OffsetHours: 3, DayStartHour: 20, DayEndHour: 20},
	{Name: Two, OffsetHours: 6, DayStartHour: 23, DayEndHour: 23},
	{Name: TwoHalf, OffsetHours: 9, DayStartHour: 2, DayEndHour: 2},
	{Name: Three, OffsetHours: 12, DayStartHour: 5, DayEndHour: 5},
	{Name: ThreeHalf, OffsetHours: 15, DayStartHour: 8, DayEndHour: 8},
}

// All returns the zones in order; the caller owns the copy.
func All() []Zone { return slices.Clone(table) }

// Names returns the zone names in table order.
func Names() []string {
	names := make([]string, len(table))
	for position, z := range table {
		names[position] = z.Name
	}

	return names
}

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

// Start is the first instant of the trading day of date (only its civil date is read) on the wall clock of location. A
// start that falls in the hour skipped by a spring forward (Zone 2.5 on 2027-03-14) is the first existing instant after it.
func (z Zone) Start(date time.Time, location *time.Location) time.Time {
	year, month, day := date.Date()
	hour := -z.DayShiftHours()
	start := time.Date(year, month, day, hour, 0, 0, 0, location)
	wanted := time.Date(year, month, day, hour, 0, 0, 0, time.UTC)
	got := time.Date(start.Year(), start.Month(), start.Day(), start.Hour(), start.Minute(), 0, 0, time.UTC)

	// time.Date does not promise which side of a gap it returns, so both are mapped to the transition itself.
	switch from, until := start.ZoneBounds(); {
	case got.After(wanted):
		return from
	case got.Before(wanted):
		return until
	default:
		return start
	}
}

// End is the first instant after trading day day: the Start of the next day.
func (z Zone) End(day time.Time, location *time.Location) time.Time {
	return z.Start(day.AddDate(0, 0, 1), location)
}

// TradingDay names the trading day of wall, an ET wall clock value carried as if it were UTC.
func (z Zone) TradingDay(wall time.Time) string {
	return wall.Add(time.Duration(z.DayShiftHours()) * time.Hour).Format(time.DateOnly)
}
