// Package model holds the candle shapes of the pairs/candles module. The API never writes them: table candles_m1 is
// loaded by the guarded flow in new_main_dashboard/backend/migrations (R16).
package model

import "time"

// Candle is one bar. Time is the bucket open on the ET clock ("YYYY-MM-DD HH:MM:SS", D19). Volume is nil when every
// minute of the bucket has a NULL volume. Spread is the MT5 spread in points of the bucket's last stored minute (D29);
// nil for Polygon charts, for a last minute without one, and before migration 085.
type Candle struct {
	Time   string
	Open   float64
	High   float64
	Low    float64
	Close  float64
	Volume *float64
	Spread *int
}

// Series is the answer of one candles request. First and Last are the ET clock of the earliest and latest stored
// minute of the chart, whatever the window, or nil when the chart has none. Zone is the exact name of a non-default
// zone and "" for Zone 1.
type Series struct {
	Chart   string
	TF      int
	Zone    string
	From    time.Time
	To      time.Time
	Candles []Candle
	First   *string
	Last    *string
}
