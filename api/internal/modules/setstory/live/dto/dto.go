// Package dto holds the v2 live-status wire shapes and their mapper. Instants are ISO-8601 on the ET clock with
// offset (D-28); every list is an array, never null.
package dto

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/live/service"
)

// Input is the query of both live-status routes. The service checks the name against the zone table (422).
type Input struct {
	Zone string `query:"zone" binding:"max=200" maxLength:"200" default:"Zone 1" description:"Zone name, exact text (no trim, no case folding). Missing, empty or Zone 1: the Zone 1 live days (unchanged). Another zone of the zone table (Zone 0, 0.5, 1, 1.5, 2, 2.5, 3 or 3.5): the live days of that zone. Any other name is 422 naming zone."`
}

// StatusResponse is the body of GET /api/v2/sst/live-status.
type StatusResponse struct {
	Data StatusData   `json:"data"`
	Meta MetaResponse `json:"meta"`
}

// StatusData is the serving flag and the live days, newest first.
type StatusData struct {
	ServingEnabled bool          `json:"serving_enabled"`
	Days           []DayResponse `json:"days"`
}

// MetaResponse counts the days, names the zone of the answer and the API clock the data age is measured against.
type MetaResponse struct {
	Total  int    `json:"total"`
	AsOfET string `json:"as_of_et"`
	Zone   string `json:"zone"`
}

// DayResponse is one live trading day.
type DayResponse struct {
	TradingDay         string             `json:"trading_day"`
	RunStatus          string             `json:"run_status"`
	IsFinal            bool               `json:"is_final"`
	RowsServed         int64              `json:"rows_served"`
	RowsProvisional    int64              `json:"rows_provisional"`
	RowsWithdrawn      int64              `json:"rows_withdrawn"`
	LastCycleAtET      *string            `json:"last_cycle_at_et"`
	LastClosedMinuteET *string            `json:"last_closed_minute_et"`
	CoverageComplete   *bool              `json:"coverage_complete"`
	Coverage           []CoverageResponse `json:"coverage"`
	DataAgeSeconds     *int64             `json:"data_age_seconds"`
	Outcome            *string            `json:"outcome"`
	Charts             []ChartResponse    `json:"charts"`
	Alerts             []string           `json:"alerts"`
}

// CoverageResponse is the finalize state of one chart.
type CoverageResponse struct {
	Chart string `json:"chart"`
	State string `json:"state"`
}

// ChartResponse is the state of one chart in the last cycle, with the D-44 SR extension counts (null when not reported).
type ChartResponse struct {
	Chart        string  `json:"chart"`
	Pair         string  `json:"pair"`
	State        string  `json:"state"`
	Reason       *string `json:"reason"`
	LastBarET    *string `json:"last_bar_et"`
	SRAddedBelow *int64  `json:"sr_added_below"`
	SRAddedAbove *int64  `json:"sr_added_above"`
}

// ToStatusResponse maps one status read.
func ToStatusResponse(status service.Status) StatusResponse {
	days := make([]DayResponse, 0, len(status.Days))
	for _, day := range status.Days {
		days = append(days, toDay(day))
	}

	return StatusResponse{
		Data: StatusData{ServingEnabled: status.ServingEnabled, Days: days},
		Meta: MetaResponse{Total: len(days), AsOfET: status.AsOf.Format(time.RFC3339), Zone: status.Zone},
	}
}

func toDay(day service.Day) DayResponse {
	coverage := make([]CoverageResponse, 0, len(day.Coverage))
	for _, entry := range day.Coverage {
		coverage = append(coverage, CoverageResponse{Chart: entry.Chart, State: entry.State})
	}

	charts := make([]ChartResponse, 0, len(day.Charts))
	for _, chart := range day.Charts {
		charts = append(charts, ChartResponse{
			Chart: chart.Chart, Pair: chart.Pair, State: chart.State, Reason: chart.Reason, LastBarET: format(chart.LastBar),
			SRAddedBelow: chart.SRAddedBelow, SRAddedAbove: chart.SRAddedAbove,
		})
	}

	alerts := append([]string{}, day.Alerts...)

	return DayResponse{
		TradingDay: day.TradingDay, RunStatus: day.RunStatus, IsFinal: day.IsFinal,
		RowsServed: day.RowsServed, RowsProvisional: day.RowsProvisional, RowsWithdrawn: day.RowsWithdrawn,
		LastCycleAtET: format(day.LastCycleAt), LastClosedMinuteET: format(day.LastClosedMinute),
		CoverageComplete: day.CoverageComplete, Coverage: coverage, DataAgeSeconds: day.DataAgeSeconds,
		Outcome: day.Outcome, Charts: charts, Alerts: alerts,
	}
}

// format renders an instant (already in the ET location) as RFC 3339 with offset; nil stays nil.
func format(instant *time.Time) *string {
	if instant == nil {
		return nil
	}

	text := instant.Format(time.RFC3339)

	return &text
}
