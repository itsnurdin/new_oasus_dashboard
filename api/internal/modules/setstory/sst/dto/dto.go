// Package dto holds the Set Story v1 wire shapes and their mappers. Field order is the FastAPI dict order, so the
// bodies stay byte-compatible: success first, then the count, then data.
package dto

import (
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// ListQuery is the query of GET /api/v1/sst/.
type ListQuery struct {
	Zone       string `query:"zone" binding:"max=200" description:"Zone filter, any string up to 200 characters, as stored (no enum). A missing zone means Zone 1 plus the legacy rows with zone '', not all zones. An explicit zone also matches rows with zone '' (v1 parity); an unknown zone answers an empty result."`
	DateFilter string `query:"date_filter" binding:"max=10" description:"Trading day D (YYYY-MM-DD) of the zone on the stored ET wall clock (written Z): the zone day starts at D-1 11:00 (Zone 0), D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date."`
	Pair       string `query:"pair" binding:"max=200" description:"sst pair name such as fx-ethusd (amarkets charts are amarket-*)."`
}

// GroupQuery is the query of the grouped and winners views.
type GroupQuery struct {
	Zone       string `query:"zone" binding:"max=200" description:"Zone filter, any string up to 200 characters, as stored (no enum). A missing zone means Zone 1 plus the legacy rows with zone '', not all zones. An explicit zone also matches rows with zone '' (v1 parity); an unknown zone answers an empty result."`
	DateFilter string `query:"date_filter" binding:"max=10" description:"Trading day D (YYYY-MM-DD) of the zone on the stored ET wall clock (written Z): the zone day starts at D-1 11:00 (Zone 0), D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date."`
}

// DatesQuery is the query of GET /api/v1/sst/dates.
type DatesQuery struct {
	Zone string `query:"zone" binding:"max=200" description:"Zone filter, any string up to 200 characters, as stored. A missing zone means Zone 1 plus the legacy rows with zone ''. Every zone but Zone 1 lists trading days of the zone, Zone 1 the stored dates. An unknown zone answers dates []."`
}

// RecordResponse is one sst row of the list view, every column of the table.
type RecordResponse struct {
	ID            int64           `json:"id"`
	Timestamp     *string         `json:"timestamp"`
	Date          *string         `json:"date"`
	Pair          string          `json:"pair"`
	StoryAction   *string         `json:"story_action"`
	Type          *string         `json:"type"`
	Zone          *string         `json:"zone"`
	DetectionZone *string         `json:"detection_zone"`
	Status        *string         `json:"status"`
	Pips          *response.Float `json:"pips"`
	AqNum         *response.Float `json:"aq_num"`
	AqType        *string         `json:"aq_type"`
	Action        *string         `json:"action"`
	Glossary      []*string       `json:"glossary"`
	CreatedAt     *string         `json:"created_at"`
	// MaxCap and MaxCapCum (D25, D26) are numbers or null once table sst has the columns, and absent before.
	MaxCap    response.OptionalFloat `json:"max_cap,omitzero"`
	MaxCapCum response.OptionalFloat `json:"max_cap_cum,omitzero"`
}

// ListResponse is the body of GET /api/v1/sst/.
type ListResponse struct {
	Success bool             `json:"success"`
	Count   int              `json:"count"`
	Data    []RecordResponse `json:"data"`
}

// GroupedRecordResponse is one row inside a chart of the grouped view (no pair, zone or created_at).
type GroupedRecordResponse struct {
	ID            int64           `json:"id"`
	Timestamp     *string         `json:"timestamp"`
	Date          *string         `json:"date"`
	StoryAction   *string         `json:"story_action"`
	Type          *string         `json:"type"`
	DetectionZone *string         `json:"detection_zone"`
	Status        *string         `json:"status"`
	Pips          *response.Float `json:"pips"`
	AqNum         *response.Float `json:"aq_num"`
	AqType        *string         `json:"aq_type"`
	Action        *string         `json:"action"`
	Glossary      []*string       `json:"glossary"`
	// MaxCap and MaxCapCum (D25, D26) are numbers or null once table sst has the columns, and absent before.
	MaxCap    response.OptionalFloat `json:"max_cap,omitzero"`
	MaxCapCum response.OptionalFloat `json:"max_cap_cum,omitzero"`
}

// PairGroupResponse is one chart of the grouped view; status is its newest status that is not "None".
type PairGroupResponse struct {
	Pair    string                  `json:"pair"`
	Zone    *string                 `json:"zone"`
	Records []GroupedRecordResponse `json:"records"`
	Status  string                  `json:"status"`
	Count   int                     `json:"count"`
}

// GroupedResponse is the body of GET /api/v1/sst/grouped: always the six charts in gsheet order.
type GroupedResponse struct {
	Success    bool                `json:"success"`
	PairsCount int                 `json:"pairs_count"`
	Data       []PairGroupResponse `json:"data"`
}

// ZoneResponse is one zone and its row count.
type ZoneResponse struct {
	Zone  string `json:"zone"`
	Count int64  `json:"count"`
}

// ZonesResponse is the body of GET /api/v1/sst/zones.
type ZonesResponse struct {
	Success bool           `json:"success"`
	Zones   []ZoneResponse `json:"zones"`
}

// DatesResponse is the body of GET /api/v1/sst/dates, newest first: calendar dates (Zone 1) or trading days (the other zones).
type DatesResponse struct {
	Success bool     `json:"success"`
	Dates   []string `json:"dates"`
}
