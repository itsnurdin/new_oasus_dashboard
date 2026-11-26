// Package repository reads the *_result tables of the quotes module through parameterised SELECTs.
package repository

import (
	"context"
	"fmt"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// tables is the compile-time allow-list of base table names; the FastAPI built them with f-strings.
var tables = map[model.Source]string{
	model.PolyEURUSD:     "poly_eurusd_result",
	model.PolyUSDCAD:     "poly_usdcad_result",
	model.MetaqEURUSD:    "metaq_eurusd_result",
	model.MetaqUSDCAD:    "metaq_usdcad_result",
	model.AmarketsEURUSD: "amarkets_eurusd_result",
	model.AmarketsUSDCAD: "amarkets_usdcad_result",
}

// suffixes maps a timezone to its table variant (FastAPI config.py get_*_tables).
var suffixes = map[model.Timezone]string{
	model.NewYork: "",
	model.Mexico:  "_utcmin6",
	model.Rio:     "_utcmin3",
}

// columns is the v1 projection; Postgres folds the unquoted names, so the keys arrive lower-cased (mr, mc_id, ...).
const columns = `time, crossnum, MR, MC_id, EntryType, ExitType, CAST(AQnum AS FLOAT) AS AQnum, aqgtatype, action, route,
	TpPdLnum, TpPdLtime`

// Repository reads the result tables.
type Repository struct {
	database *gorm.DB
}

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	return &Repository{database: database}
}

// TableName resolves the allow-listed table of source in timezone.
func TableName(source model.Source, timezone model.Timezone) (string, error) {
	base, knownSource := tables[source]
	suffix, knownTimezone := suffixes[timezone]

	if !knownSource || !knownTimezone {
		return "", fmt.Errorf("no result table for source %q in timezone %q", source, timezone)
	}

	return base + suffix, nil
}

// Latest reads the newest limit rows of source in timezone, ORDER BY time DESC.
func (r *Repository) Latest(ctx context.Context, source model.Source, timezone model.Timezone, limit int) ([]postgres.Row, error) {
	table, err := TableName(source, timezone)
	if err != nil {
		return nil, err
	}

	// table comes only from the allow-list above, never from request text.
	statement := "SELECT " + columns + " FROM " + table + " ORDER BY time DESC LIMIT ?"

	return postgres.ReadRows(ctx, r.database, statement, limit)
}
