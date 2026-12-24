// Package service holds the live-status rules: 503 while the P3_031 views are missing, no day while serving is off,
// the six charts in gsheet order, every instant on the ET clock, and the data age against the API clock.
package service

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	// Embeds zoneinfo so the ET rendering never depends on the host (the binary also embeds it from cmd/server).
	_ "time/tzdata"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

const (
	// DetailNotInstalled is the 503 detail while view sst_live_status or sst_live_serving is missing.
	DetailNotInstalled = "live ledger not installed"
	// StateUnknown is the state of a chart the stored JSON does not report.
	StateUnknown = "unknown"
	// messageZone is the 422 message of a zone name the zone table does not hold.
	messageZone = `must be one of ["Zone 1" "Zone 2" "Zone 3"]`
	paramZone   = "zone"
	// detailInvalid is the 422 detail, the violation names the parameter.
	detailInvalid = "the request has invalid parameters"
	// MaxDays is the most live days one answer lists (view sst_live_status, spec 5.6).
	MaxDays = 3

	easternZone = "America/New_York"
)

// chart is one chart id and its sst pair name.
type chart struct {
	id   string
	pair string
}

// charts is the gsheet order of the six charts with their sst pair names.
var charts = []chart{
	{"peth", "poly-ethusd"},
	{"pbtc", "poly-btcusd"},
	{"fxeth", "fx-ethusd"},
	{"fxbtc", "fx-btcusd"},
	{"aeth", "amarket-ethusd"},
	{"abtc", "amarket-btcusd"},
}

// eastern is the ET location; zoneinfo is embedded, so loading never fails at run time.
var eastern = mustLoad(easternZone)

func mustLoad(name string) *time.Location {
	location, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}

	return location
}

// Service serves the live-status read.
type Service struct {
	repository Repository
	now        clock.Clock
}

// New returns a Service over repository; a nil now reads the wall clock.
func New(repository Repository, now clock.Clock) *Service {
	return &Service{repository: repository, now: clock.OrReal(now)}
}

// Status answers the live-status read of one zone (exact name; empty is Zone 1, a name outside the zone table is 422): 503 DetailNotInstalled while a view is missing, else the serving flag and,
// only while serving is on, the live days newest first.
func (s *Service) Status(ctx context.Context, zoneName string) (Status, error) {
	clockZone, known := zone.Of(zoneName)
	if !known {
		return Status{}, apperror.Validation(detailInvalid, apperror.Param(paramZone, messageZone))
	}

	name := clockZone.Name

	installed, err := s.repository.Installed(ctx, name)
	if err != nil {
		return Status{}, err
	}

	if !installed {
		return Status{}, apperror.Unavailable(DetailNotInstalled, nil)
	}

	serving, err := s.repository.ServingEnabled(ctx, name)
	if err != nil {
		return Status{}, err
	}

	asOf := s.now().In(eastern)
	status := Status{Zone: name, ServingEnabled: serving, Days: []Day{}, AsOf: asOf}

	if !serving {
		return status, nil
	}

	horizon, err := s.repository.Horizon(ctx, name)
	if err != nil {
		return Status{}, err
	}

	status.HorizonTD = horizon

	rows, err := s.repository.Days(ctx, name)
	if err != nil {
		return Status{}, err
	}

	for _, row := range rows {
		day, err := toDay(row, asOf)
		if err != nil {
			return Status{}, fmt.Errorf("live day %s: %w", row.TradingDay, err)
		}

		status.Days = append(status.Days, day)
	}

	return status, nil
}

func toDay(row DayRow, asOf time.Time) (Day, error) {
	chartStates, err := decodeCharts(row.Charts)
	if err != nil {
		return Day{}, fmt.Errorf("charts: %w", err)
	}

	coverage, err := decodeCoverage(row.Coverage)
	if err != nil {
		return Day{}, fmt.Errorf("coverage: %w", err)
	}

	alerts := []string{}
	if row.Alerts != nil {
		if err := json.Unmarshal([]byte(*row.Alerts), &alerts); err != nil {
			return Day{}, fmt.Errorf("alerts: %w", err)
		}
	}

	day := Day{
		TradingDay: row.TradingDay, RunStatus: row.RunStatus, IsFinal: row.IsFinalDay,
		RowsServed: row.RowsServed, RowsProvisional: row.RowsProvisional, RowsWithdrawn: row.RowsWithdrawn,
		CoverageComplete: row.CoverageComplete, Coverage: coverage, Outcome: row.Outcome,
		Charts: chartStates, Alerts: alerts,
	}

	if row.LastCycleFinishedAt != nil {
		finished := row.LastCycleFinishedAt.In(eastern)
		age := max(int64(asOf.Sub(finished)/time.Second), 0)
		day.LastCycleAt, day.DataAgeSeconds = &finished, &age
	}

	if row.LastCutUTC != nil {
		closed := row.LastCutUTC.Add(-time.Minute).In(eastern)
		day.LastClosedMinute = &closed
	}

	return day, nil
}

// storedChart is one value of live_cycle.charts: {state, reason, last_bar_utc, a_rows, b_rows, sr_added_below,
// sr_added_above}; the row counts are not served, the D-44 SR extension counts are passed through.
type storedChart struct {
	State        *string `json:"state"`
	Reason       *string `json:"reason"`
	LastBarUTC   *string `json:"last_bar_utc"`
	SRAddedBelow *int64  `json:"sr_added_below"`
	SRAddedAbove *int64  `json:"sr_added_above"`
}

// decodeCharts maps the charts JSON onto the six charts in gsheet order. A chart it does not report is StateUnknown;
// a key that is no chart id is not served.
func decodeCharts(raw *string) ([]ChartState, error) {
	stored := map[string]storedChart{}
	if raw != nil {
		if err := json.Unmarshal([]byte(*raw), &stored); err != nil {
			return nil, err
		}
	}

	states := make([]ChartState, 0, len(charts))

	for _, entry := range charts {
		state := ChartState{Chart: entry.id, Pair: entry.pair, State: StateUnknown}

		if value, ok := stored[entry.id]; ok {
			if value.State != nil {
				state.State = *value.State
			}

			state.Reason = value.Reason
			state.LastBar = parseUTC(value.LastBarUTC)
			state.SRAddedBelow, state.SRAddedAbove = srCount(value.SRAddedBelow), srCount(value.SRAddedAbove)
		}

		states = append(states, state)
	}

	return states, nil
}

// srCount passes a D-44 SR extension count through; a negative count is no count (nil), as the contract has minimum 0.
func srCount(value *int64) *int64 {
	if value == nil || *value < 0 {
		return nil
	}

	return value
}

// decodeCoverage maps live_run_coverage.coverage onto the six charts in gsheet order. A chart value is either the
// state text or an object with a state field; anything else, or a chart it does not name, is StateUnknown. A NULL
// coverage (day still open) is an empty list.
func decodeCoverage(raw *string) ([]Coverage, error) {
	if raw == nil {
		return []Coverage{}, nil
	}

	stored := map[string]json.RawMessage{}
	if err := json.Unmarshal([]byte(*raw), &stored); err != nil {
		return nil, err
	}

	coverage := make([]Coverage, 0, len(charts))

	for _, entry := range charts {
		coverage = append(coverage, Coverage{Chart: entry.id, State: coverageState(stored[entry.id])})
	}

	return coverage, nil
}

func coverageState(value json.RawMessage) string {
	var state string
	if json.Unmarshal(value, &state) == nil {
		return state
	}

	var object struct {
		State *string `json:"state"`
	}

	if json.Unmarshal(value, &object) == nil && object.State != nil {
		return *object.State
	}

	return StateUnknown
}

// parseUTC reads an ISO-8601 instant (with offset, or naive = UTC as the key name says) into the ET location; a missing
// or unreadable value is nil.
func parseUTC(value *string) *time.Time {
	if value == nil {
		return nil
	}

	for _, layout := range []string{time.RFC3339Nano, "2006-01-02T15:04:05.999999999"} {
		if parsed, err := time.Parse(layout, *value); err == nil {
			inEastern := parsed.In(eastern)

			return &inEastern
		}
	}

	return nil
}
