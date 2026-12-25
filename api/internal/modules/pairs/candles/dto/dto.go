// Package dto holds the v2 candles wire shapes and their mappers. v2 bodies are {data, meta} with plain JSON numbers.
package dto

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
)

// Input is the path and query input of GET /api/v2/pairs/{chart}/candles. The service validates the values so that
// every bad parameter is named in one 422; the binding only requires from and to.
type Input struct {
	Chart string
	From  string  `query:"from" binding:"required" required:"true" format:"date" description:"First trading day D (inclusive); the window opens at the zone day start of from: the zone day starts at D-1 11:00 (Zone 0), D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date."`
	To    string  `query:"to" binding:"required" required:"true" format:"date" description:"Last trading day D (inclusive); the window closes before the zone day end of to. to minus from is at most 30 days."`
	TF    *int    `query:"tf" default:"15" description:"Candle size in minutes, one of 1, 5, 15, 60, 240; buckets start at the trading-day start of the zone: 11:00 Zone 0, 14:00 Zone 0.5, 17:00 Zone 1, 20:00 Zone 1.5, 23:00 Zone 2, 02:00 Zone 2.5, 05:00 Zone 3, 08:00 Zone 3.5 (ET)."`
	Zone  *string `query:"zone" binding:"omitempty,max=200" maxLength:"200" default:"Zone 1" description:"Zone name, exact text. Missing or Zone 1: window [from-1 17:00 ET, to 17:00 ET) and 17:00 ET buckets. Another zone (Zone 0, 0.5, 1, 1.5, 2, 2.5, 3 or 3.5): the window of its trading days and buckets from its day start (11:00 Zone 0, 14:00 Zone 0.5, 17:00 Zone 1, 20:00 Zone 1.5, 23:00 Zone 2, 02:00 Zone 2.5, 05:00 Zone 3, 08:00 Zone 3.5 (ET)). A zone with no configured clock is 422 naming zone."`
}

// ToRequest maps the input onto the service request.
func (i Input) ToRequest() service.Request {
	return service.Request{Chart: i.Chart, From: i.From, To: i.To, TF: i.TF, Zone: i.Zone}
}

// CandleResponse is one bar; time is the bucket open on the ET clock and volume is null when no minute carries one.
// spread is the MT5 spread in points of the bucket's last stored minute, null for Polygon charts (D29).
type CandleResponse struct {
	Time   string   `json:"time"`
	Open   float64  `json:"open"`
	High   float64  `json:"high"`
	Low    float64  `json:"low"`
	Close  float64  `json:"close"`
	Volume *float64 `json:"volume"`
	Spread *int     `json:"spread"`
}

// MetaResponse describes the series; first and last are the ET clock of the chart's earliest and latest stored minute.
type MetaResponse struct {
	Chart string  `json:"chart"`
	TF    int     `json:"tf"`
	From  string  `json:"from"`
	To    string  `json:"to"`
	Total int     `json:"total"`
	First *string `json:"first"`
	Last  *string `json:"last"`
	// Zone is present only for a non-default zone; a Zone 1 body is byte-identical to the one without zone support.
	Zone *string `json:"zone,omitempty"`
}

// SeriesResponse is the body of GET /api/v2/pairs/{chart}/candles.
type SeriesResponse struct {
	Data []CandleResponse `json:"data"`
	Meta MetaResponse     `json:"meta"`
}

// ToSeriesResponse maps one series; data is always an array, [] for an empty window.
func ToSeriesResponse(series model.Series) SeriesResponse {
	data := make([]CandleResponse, 0, len(series.Candles))
	for _, candle := range series.Candles {
		data = append(data, CandleResponse{
			Time: candle.Time, Open: candle.Open, High: candle.High, Low: candle.Low, Close: candle.Close,
			Volume: candle.Volume, Spread: candle.Spread,
		})
	}

	var zone *string
	if series.Zone != "" {
		zone = &series.Zone
	}

	return SeriesResponse{
		Data: data,
		Meta: MetaResponse{
			Chart: series.Chart, TF: series.TF, From: series.From.Format(time.DateOnly), To: series.To.Format(time.DateOnly),
			Total: len(data), First: series.First, Last: series.Last, Zone: zone,
		},
	}
}
