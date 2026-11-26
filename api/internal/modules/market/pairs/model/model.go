// Package model names the trading pairs of the history view and their result tables (FastAPI data_service.py:218-231).
package model

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Pair is a history pair name. The amarkets charts are spelled "amarkets-*" here, "amarket-*" in sst.
type Pair string

// CryptoPairs and ForexPairs are the v1 /pairs/list answer, in v1 order.
var (
	CryptoPairs = []Pair{"amarkets-btcusd", "amarkets-ethusd", "poly-btcusd", "poly-ethusd", "fx-btcusd", "fx-ethusd"}
	ForexPairs  = []Pair{"amarkets-eurusd", "amarkets-usdcad", "metaq-eurusd", "metaq-usdcad", "poly-eurusd", "poly-usdcad"}
)

// History is the newest rows of one pair.
type History struct {
	Pair    string
	Rows    []postgres.Row
	TakenAt time.Time
}
