// Package repository reads the base *_result table of one pair through a parameterised SELECT.
package repository

import (
	"context"
	"fmt"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// tables is the compile-time allow-list of FastAPI data_service.py:218-231 (12 entries, newyork variant only).
var tables = map[model.Pair]string{
	"amarkets-btcusd": "amarkets_btcusd_result",
	"amarkets-ethusd": "amarkets_ethusd_result",
	"poly-btcusd":     "poly_btc_result",
	"poly-ethusd":     "poly_eth_result",
	"fx-btcusd":       "fx_btcusd_result",
	"fx-ethusd":       "fx_ethusd_result",
	"amarkets-eurusd": "amarkets_eurusd_result",
	"amarkets-usdcad": "amarkets_usdcad_result",
	"metaq-eurusd":    "metaq_eurusd_result",
	"metaq-usdcad":    "metaq_usdcad_result",
	"poly-eurusd":     "poly_eurusd_result",
	"poly-usdcad":     "poly_usdcad_result",
}

const columns = `time, crossnum, MR, MC_id, EntryType, ExitType, CAST(AQnum AS FLOAT) AS AQnum, aqgtatype, action, route,
	TpPdLnum, TpPdLtime`

// Repository reads the pair tables.
type Repository struct {
	database *gorm.DB
}

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	return &Repository{database: database}
}

// Known reports whether pair has a table.
func (r *Repository) Known(pair model.Pair) bool {
	_, ok := tables[pair]

	return ok
}

// TableName resolves the allow-listed table of pair.
func TableName(pair model.Pair) (string, error) {
	table, ok := tables[pair]
	if !ok {
		return "", fmt.Errorf("no result table for pair %q", pair)
	}

	return table, nil
}

// Latest reads the newest limit rows of pair, ORDER BY time DESC.
func (r *Repository) Latest(ctx context.Context, pair model.Pair, limit int) ([]postgres.Row, error) {
	table, err := TableName(pair)
	if err != nil {
		return nil, err
	}

	// table comes only from the allow-list above, never from request text.
	statement := "SELECT " + columns + " FROM " + table + " ORDER BY time DESC LIMIT ?"

	return postgres.ReadRows(ctx, r.database, statement, limit)
}
