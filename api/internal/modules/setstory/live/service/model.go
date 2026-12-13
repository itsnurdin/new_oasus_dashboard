package service

import "time"

// Status is the answer of one live-status read. AsOf is the API clock on the ET wall clock; every instant below is in
// the ET location too, so the wire layer only formats.
type Status struct {
	ServingEnabled bool
	Days           []Day
	AsOf           time.Time
}

// Day is one live trading day. The nil pointers are the SQL NULLs of the view: no cycle recorded yet (LastCycleAt,
// LastClosedMinute, DataAgeSeconds, Outcome) or a day still open (CoverageComplete, and then Coverage is empty).
type Day struct {
	TradingDay       string
	RunStatus        string
	IsFinal          bool
	RowsServed       int64
	RowsProvisional  int64
	RowsWithdrawn    int64
	LastCycleAt      *time.Time
	LastClosedMinute *time.Time
	CoverageComplete *bool
	Coverage         []Coverage
	DataAgeSeconds   *int64
	Outcome          *string
	Charts           []ChartState
	Alerts           []string
}

// Coverage is the finalize record of one chart; State is passed through as stored.
type Coverage struct {
	Chart string
	State string
}

// ChartState is the state of one chart in the last cycle; State and Reason are passed through as stored.
type ChartState struct {
	Chart   string
	Pair    string
	State   string
	Reason  *string
	LastBar *time.Time
}
