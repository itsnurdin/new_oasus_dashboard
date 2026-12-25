// Package service holds the demo-order rules: the parameter checks (422 naming each bad parameter), 503 while the
// P3_036 views are missing, and the limit+1 read that makes truncation visible. The window is a range of trading days
// D of the zone (package zone); the view already carries each row's trading day, so the filter is a date range.
package service

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	// Embeds zoneinfo so the ET rendering never depends on the host (the binary also embeds it from cmd/server).
	_ "time/tzdata"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

const (
	// DefaultLimit is the most rows one answer carries when the request names no limit.
	DefaultLimit = 1000
	// MaxLimit is the largest accepted limit.
	MaxLimit = 5000
	// MaxSpanDays is the largest to minus from: 366 trading days, both ends included.
	MaxSpanDays = 365

	// DetailNotInstalled is the 503 detail while view trade_orders or trade_switch is missing.
	DetailNotInstalled = "trade ledger not installed"

	// ZoneOne is the default zone (a request without zone).
	ZoneOne = zone.One
	// ZoneTwo is the Zone 2 demo trade (D-55).
	ZoneTwo = zone.Two
	// ZoneThree (D-56) has no order until migration P3_044 and its shadow worker write one.
	ZoneThree = zone.Three

	paramFrom  = "from"
	paramTo    = "to"
	paramChart = "chart"
	paramZone  = "zone"
	paramLimit = "limit"

	detailInvalid    = "Some values are invalid. Fix them and try again."
	detailWindowSpan = "window exceeds 366 trading days"
	messageDate      = "must be a calendar date in the form YYYY-MM-DD"
	messageBeforeTo  = "must not be before from"
	messageSpan      = "to minus from is at most 365 days"

	easternZone = "America/New_York"
)

// messageZone names every zone of the zone table.
var messageZone = fmt.Sprintf("must be one of %q", zone.Names())

// Charts is the allow-list of chart ids in gsheet order. Every chart can have orders (demo scope = all six charts, each
// executed at amarkets by asset); a chart without orders answers an empty list, an unknown id is 422.
var Charts = []string{"peth", "pbtc", "fxeth", "fxbtc", "aeth", "abtc"}

// eastern is the ET location; zoneinfo is embedded, so loading never fails at run time.
var eastern = mustLoad(easternZone)

func mustLoad(name string) *time.Location {
	location, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}

	return location
}

// Request is the parsed query of one orders call; a nil Limit means DefaultLimit, a nil Chart means every chart and a
// nil or empty Zone means ZoneOne.
type Request struct {
	From  string
	To    string
	Chart *string
	Zone  *string
	Limit *int
}

// Service serves the order reads.
type Service struct {
	repository Repository
	now        clock.Clock
}

// New returns a Service over repository; a nil now reads the wall clock.
func New(repository Repository, now clock.Clock) *Service {
	return &Service{repository: repository, now: clock.OrReal(now)}
}

// Orders answers request: 422 for a bad parameter or window (every bad one named in one answer), 503
// DetailNotInstalled while a view is missing, else the orders of the window (an empty window is a list with no order,
// never an error) and the order switch.
func (s *Service) Orders(ctx context.Context, request Request) (model.List, error) {
	query, limit, err := parse(request)
	if err != nil {
		return model.List{}, err
	}

	installed, err := s.repository.Installed(ctx)
	if err != nil {
		return model.List{}, err
	}

	if !installed {
		return model.List{}, apperror.Unavailable(DetailNotInstalled, nil)
	}

	zoneColumn, err := s.repository.HasZoneColumn(ctx)
	if err != nil {
		return model.List{}, err
	}

	// Fail safe while migration P3_042 is not applied: the view has no order of another zone, so every other zone is an empty list and
	// Zone 1 is read exactly as before.
	var rows []model.Order

	if zoneColumn || query.Zone == ZoneOne {
		query.ZoneColumn = zoneColumn

		rows, err = s.repository.Orders(ctx, query)
		if err != nil {
			return model.List{}, err
		}
	}

	truncated := len(rows) > limit
	if truncated {
		rows = rows[:limit]
	}

	if rows == nil {
		rows = []model.Order{}
	}

	order, err := s.repository.Switch(ctx)
	if err != nil {
		return model.List{}, err
	}

	return model.List{
		Orders: rows, Truncated: truncated, Switch: order, From: query.From, To: query.To, Chart: query.Chart,
		AsOf: s.now().In(eastern),
	}, nil
}

// parse validates request and returns the repository query (Limit = limit + 1) and the limit asked for.
func parse(request Request) (Query, int, error) {
	from, to, window := parseWindow(request)

	zoneName, zoneProblems := parseZone(request.Zone)
	violations := slices.Concat(window.violations, chartViolations(request.Chart), zoneProblems)

	limit := DefaultLimit
	if request.Limit != nil {
		limit = *request.Limit
	}

	if limit < 1 || limit > MaxLimit {
		violations = append(violations, apperror.Param(paramLimit, fmt.Sprintf("must be between 1 and %d", MaxLimit)))
	}

	if len(violations) > 0 {
		detail := detailInvalid
		if window.spanTooLong && len(violations) == 1 {
			detail = detailWindowSpan
		}

		return Query{}, 0, apperror.Validation(detail, violations...)
	}

	return Query{From: from, To: to, Chart: request.Chart, Zone: zoneName, Limit: limit + 1}, limit, nil
}

// parseZone normalises the zone: missing or empty is ZoneOne; the name is exact (no trim, no case folding) and must be
// a zone of the zone table, else a violation naming zone.
func parseZone(name *string) (string, []apperror.Violation) {
	if name == nil {
		return ZoneOne, nil
	}

	clock, known := zone.Of(*name)
	if !known {
		return "", []apperror.Violation{apperror.Param(paramZone, messageZone)}
	}

	return clock.Name, nil
}

// windowCheck is the outcome of the from / to checks.
type windowCheck struct {
	violations  []apperror.Violation
	spanTooLong bool
}

// parseWindow reads from and to and checks the order and the span (at most MaxSpanDays between them).
func parseWindow(request Request) (from, to time.Time, check windowCheck) {
	from, fromErr := time.Parse(time.DateOnly, request.From)
	if fromErr != nil {
		check.violations = append(check.violations, apperror.Param(paramFrom, messageDate))
	}

	to, toErr := time.Parse(time.DateOnly, request.To)
	if toErr != nil {
		check.violations = append(check.violations, apperror.Param(paramTo, messageDate))
	}

	if fromErr != nil || toErr != nil {
		return from, to, check
	}

	switch {
	case to.Before(from):
		check.violations = append(check.violations, apperror.Param(paramTo, messageBeforeTo))
	case to.Sub(from) > MaxSpanDays*24*time.Hour:
		check.spanTooLong = true

		check.violations = append(check.violations, apperror.Param(paramTo, messageSpan))
	}

	return from, to, check
}

// chartViolations rejects a chart id that is not on the allow-list.
func chartViolations(chart *string) []apperror.Violation {
	if chart == nil || slices.Contains(Charts, *chart) {
		return nil
	}

	return []apperror.Violation{apperror.Param(paramChart, "must be one of ["+strings.Join(Charts, " ")+"]")}
}
