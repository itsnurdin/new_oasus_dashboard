// Package model holds the Set Story row as read from table sst. The API never writes it: rows arrive only through the
// guarded SQL migrations of new_main_dashboard/backend/migrations (R16).
package model

import "time"

// PairOrder is the gsheet chart order peth, pbtc, fxeth, fxbtc, aeth, abtc, in sst pair names (FastAPI sst.py:16-23).
// The sst table spells the amarkets charts "amarket-*" (no s); the history tables spell them "amarkets-*".
var PairOrder = []string{
	"poly-ethusd",
	"poly-btcusd",
	"fx-ethusd",
	"fx-btcusd",
	"amarket-ethusd",
	"amarket-btcusd",
}

// StatusNone is the stored status of a row that carries no status token.
const StatusNone = "None"

// Record is one sst row. Nullable columns are pointers so a NULL stays null on the wire, as in v1.
type Record struct {
	ID            int64
	Timestamp     *time.Time
	Date          *time.Time
	Pair          string
	StoryAction   *string
	Type          *string
	Zone          *string
	DetectionZone *string
	Status        *string
	Pips          *float64
	AqNum         *float64
	AqType        *string
	Action        *string
	// Glossary is the TEXT[] column; a NULL array is empty, a NULL element stays nil.
	Glossary  []*string
	CreatedAt *time.Time
}

// HasStatus reports whether the row carries a status token: not NULL, not empty and not "None" (Python truthiness).
func (r Record) HasStatus() bool {
	return r.Status != nil && *r.Status != "" && *r.Status != StatusNone
}

// ZoneCount is one zone and its row count.
type ZoneCount struct {
	Zone  string
	Count int64
}
