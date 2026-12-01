// Package service holds the candle rules: the chart allow-list, the timeframe enum, the trading-day window on the ET
// clock and the answer order 404 (chart) -> 422 (parameters) -> 503 (feed not loaded) -> data.
package service

import (
	"context"
	"slices"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
)

const (
	// DefaultTF is the timeframe in minutes when the request names none.
	DefaultTF = 15

	detailUnknownChart = "No chart has this id."
	detailFeedMissing  = "price feed not loaded"
	messageDate        = "must be a calendar date in the form YYYY-MM-DD"
	messageTF          = "must be one of [1 5 15 60 240]"
)

// Charts is the allow-list of chart ids in gsheet order (peth, pbtc, fxeth, fxbtc, aeth, abtc).
var Charts = []string{"peth", "pbtc", "fxeth", "fxbtc", "aeth", "abtc"}

// Timeframes is the enum of bucket sizes in minutes.
var Timeframes = []int{1, 5, 15, 60, 240}

// Request is the parsed input of one candles call; TF nil means DefaultTF.
type Request struct {
	Chart string
	From  string
	To    string
	TF    *int
}

// Service serves the candle reads.
type Service struct {
	repository Repository
}

// New returns a Service over repository.
func New(repository Repository) *Service {
	return &Service{repository: repository}
}

// Candles answers request. An unknown chart is 404, a bad parameter or window 422 naming the parameter, a missing
// table candles_m1 503 "price feed not loaded". An empty window is a series with no candles, never an error.
func (s *Service) Candles(ctx context.Context, request Request) (model.Series, error) {
	if !slices.Contains(Charts, request.Chart) {
		return model.Series{}, apperror.NotFound(detailUnknownChart)
	}

	from, to, tf, err := parse(request)
	if err != nil {
		return model.Series{}, err
	}

	start, end, err := Window(from, to)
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

	candles, err := s.repository.Candles(ctx, Query{Chart: request.Chart, TF: tf, Start: start, End: end})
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

	return model.Series{Chart: request.Chart, TF: tf, From: from, To: to, Candles: candles, First: first, Last: last}, nil
}

// parse reads from, to and tf and reports every bad one in a single 422.
func parse(request Request) (from, to time.Time, tf int, err error) {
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

	if len(violations) > 0 {
		return time.Time{}, time.Time{}, 0, apperror.Validation(detailInvalid, violations...)
	}

	return from, to, tf, nil
}
