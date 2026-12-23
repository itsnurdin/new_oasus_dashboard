// Package model names the six pipeline charts, their CSV files and the display columns (FastAPI pipeline.py).
package model

import "github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"

import "errors"

// DefaultZone is the zone of every request without zone: the CSV files and the Zone 1 live ledger (the default path).
const DefaultZone = zone.One

// ErrZoneLedgerMissing is returned by a zone read when the zone-keyed ledger views are not installed (migration
// P3_038 not applied). The service reads it as a zone without rows.
var ErrZoneLedgerMissing = errors.New("zone Single Story ledger views are not installed")

// Chart is a pipeline chart key. The order is the FastAPI PAIRS dict order, which the /all body keeps.
type Chart string

// The six charts.
const (
	AETH  Chart = "aeth"
	ABTC  Chart = "abtc"
	PETH  Chart = "peth"
	PBTC  Chart = "pbtc"
	FXETH Chart = "fxeth"
	FXBTC Chart = "fxbtc"
)

// Charts lists the charts in v1 order.
func Charts() []Chart { return []Chart{AETH, ABTC, PETH, PBTC, FXETH, FXBTC} }

// DisplayColumns are the 13 columns every row carries (repo pipeline.py, incl. DomainName; D15).
func DisplayColumns() []string {
	return []string{
		"time", "crossnum", "MR", "TpPdLnum", "TpPdLtime", "MC_id", "action", "route", "EntryType", "ExitType", "AQnum",
		"AQGTAtype", "DomainName",
	}
}

// otherSpellings are the extra CSV header names of a display column (FastAPI COL_ALIASES minus the column itself).
var otherSpellings = map[string][]string{
	"time":       {"Time"},
	"crossnum":   {"CrossNum"},
	"MR":         {"mr"},
	"TpPdLnum":   {"tppdlnum"},
	"TpPdLtime":  {"tppdltime"},
	"MC_id":      {"mc_id"},
	"action":     {"Action"},
	"route":      {"Route"},
	"EntryType":  {"entrytype"},
	"ExitType":   {"exittype"},
	"AQnum":      {"aqnum"},
	"AQGTAtype":  {"aqgtatype", "AQGtatype"},
	"DomainName": {"domainname", "domain_name"},
}

// Aliases lists the CSV header names a column may arrive under, the column itself first; first match wins.
func Aliases(column string) []string {
	return append([]string{column}, otherSpellings[column]...)
}

// Table is one parsed CSV file: the raw header and the records. Exists is false when the file is absent.
type Table struct {
	Exists  bool
	Header  []string
	Records [][]string
}

// Row is one output row: the selected columns and their stripped values, in column order.
type Row struct {
	Columns []string
	Values  []string
}

// Value returns the value of column, or "".
func (r Row) Value(column string) string {
	for index, name := range r.Columns {
		if name == column {
			return r.Values[index]
		}
	}

	return ""
}

// Range is the optional date filter; nil bounds do not filter and are echoed as null.
type Range struct {
	From *string
	To   *string
}

// Live is the live Single Story switch as read once per request (D-48, view pipeline_live_serving of P3_032). Enabled
// is true only while the switch is on and a horizon is known; HorizonTD is the api_v1 pipeline release horizon
// 'YYYY-MM-DD': the trading days after it are served from the live ledger, never from the CSV files.
type Live struct {
	Enabled   bool
	HorizonTD string
}

// LiveRecord is one served live row of view pipeline_live_row: its cells (the 17 served columns, verbatim text).
type LiveRecord struct {
	Cells map[string]string
}
