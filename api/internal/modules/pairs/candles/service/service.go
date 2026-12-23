// Package service holds the candle rules: the chart allow-list, the timeframe enum, the trading-day window on the ET
// clock and the answer order 404 (chart) -> 422 (parameters) -> 503 (feed not loaded) -> data.
package service

import (
	"context"
	"slices"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

const (
	// DefaultTF is the timeframe in minutes when the request names none.
	DefaultTF = 15

	detailUnknownChart = "No chart has this id."
	detailFeedMissing  = "price feed not loaded"
	messageDate        = "must be a calendar date in the form YYYY-MM-DD"
	messageTF          = "must be one of [1 5 15 60 240]"
	messageZone        = "zone must be a configured zone"
)

// Charts is the allow-list of chart ids in gsheet order (peth, pbtc, fxeth, fxbtc, aeth, abtc).
var Charts = []string{"peth", "pbtc", "fxeth", "fxbtc", "aeth", "abtc"}

// Timeframes is the enum of bucket sizes in minutes.
var Timeframes = []int{1, 5, 15, 60, 240}

// Request is the parsed input of one candles call; TF nil means DefaultTF, Zone nil or empty means DefaultZone.
type Request struct {
	Chart string
	From  string
	To    string
	TF    *int
	Zone  *string
}

// Service serves the candle reads.
type Service struct {
	repository Repository
}

// New returns a Service over repository.
func New(repository Repository) *Service {
	return &Service{repository: repository}
}

// Candles answers request. An unknown chart is 404, a bad parameter, a zone without a configured clock or a bad window
// 422 naming the parameter (never the Zone 1 window for such a zone), a missing
// table candles_m1 503 "price feed not loaded". An empty window is a series with no candles, never an error.
func (s *Service) Candles(ctx context.Context, request Request) (model.Series, error) {
	if !slices.Contains(Charts, request.Chart) {
		return model.Series{}, apperror.NotFound(detailUnknownChart)
	}

	from, to, tf, clock, err := parse(request)
	if err != nil {
		return model.Series{}, err
	}

	start, end, err := WindowIn(from, to, clock)
	if err != nil {
		return model.Series{}, err
	}

	available, err := s.repository.Available(ctx)
	if err != nil {
		return model.Series{}, err
	}

	if !available {
		return model.Series{}, apperror.Unavailable(detailFeedMissing, nil)
	}

	zone := nonDefaultZone(request.Zone)

	candles, err := s.repository.Candles(ctx, Query{Chart: request.Chart, TF: tf, Zone: zone, Start: start, End: end})
	if err != nil {
		return model.Series{}, err
	}

	first, last, err := s.repository.Bounds(ctx, request.Chart)
	if err != nil {
		return model.Series{}, err
	}

	if candles == nil {
		candles = []model.Candle{}
	}

	return model.Series{Chart: request.Chart, TF: tf, From: from, To: to, Zone: zone, Candles: candles, First: first, Last: last}, nil
}

// nonDefaultZone is the zone name to carry on the query and the series: "" for the default zone, the exact name else.
func nonDefaultZone(zone *string) string {
	if zone == nil || IsDefaultZone(*zone) {
		return ""
	}

	return *zone
}

// parse reads from, to, tf and zone and reports every bad one in a single 422.
func parse(request Request) (from, to time.Time, tf int, clock zone.Zone, err error) {
	var violations []apperror.Violation

	from, fromErr := time.Parse(time.DateOnly, request.From)
	if fromErr != nil {
		violations = append(violations, apperror.Param(paramFrom, messageDate))
	}

	to, toErr := time.Parse(time.DateOnly, request.To)
	if toErr != nil {
		violations = append(violations, apperror.Param(paramTo, messageDate))
	}

	tf = DefaultTF
	if request.TF != nil {
		tf = *request.TF
	}

	if !slices.Contains(Timeframes, tf) {
		violations = append(violations, apperror.Param(paramTF, messageTF))
	}

	clock, known := ClockOf(nonDefaultZone(request.Zone))
	if !known {
		violations = append(violations, apperror.Param(paramZone, messageZone))
	}

	if len(violations) > 0 {
		return time.Time{}, time.Time{}, 0, zone.Zone{}, apperror.Validation(detailInvalid, violations...)
	}

	return from, to, tf, clock, nil
}
