package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// The live statements read the P3_032 views through the session search_path (oasus_v1,public on the VM) as role
// oasus_ro (SELECT only). Only the chart (validated enum) and validated dates are bound as parameters.
const (
	sqlLiveInstalled = `SELECT to_regclass('pipeline_live_row') IS NOT NULL
	AND to_regclass('pipeline_live_serving') IS NOT NULL AS installed`

	sqlLiveServing = `SELECT coalesce(bool_and(serving_enabled), false) AS enabled,
	to_char(max(horizon_td), 'YYYY-MM-DD') AS horizon_td
FROM pipeline_live_serving`

	sqlLiveRows = `SELECT cells::text AS cells FROM pipeline_live_row WHERE chart = ?`

	sqlLiveFrom = ` AND ts_et >= CAST(? AS date)`

	sqlLiveTo = ` AND ts_et < CAST(? AS date) + 1`

	sqlLiveOrder = ` ORDER BY ts_et, seq, run_id`
)

// isoDate is the only date text pushed into the SQL; any other v1 date text is filtered in the service only.
var isoDate = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

// Live is the GORM-backed read access to the live Single Story views (D-48). It never writes.
type Live struct {
	database *gorm.DB
}

// NewLive returns a Live over database.
func NewLive(database *gorm.DB) *Live {
	return &Live{database: database}
}

// Serving reads the switch and the horizon, asked per request so applying P3_032 needs no API restart. A missing
// view reads as switched off; the horizon is read only while the switch is on.
func (l *Live) Serving(ctx context.Context) (model.Live, error) {
	var installed struct {
		Installed bool `gorm:"column:installed"`
	}

	if err := l.database.WithContext(ctx).Raw(sqlLiveInstalled).Scan(&installed).Error; err != nil {
		return model.Live{}, postgres.ReadError(err)
	}

	if !installed.Installed {
		return model.Live{}, nil
	}

	var serving struct {
		Enabled bool    `gorm:"column:enabled"`
		Horizon *string `gorm:"column:horizon_td"`
	}

	if err := l.database.WithContext(ctx).Raw(sqlLiveServing).Scan(&serving).Error; err != nil {
		return model.Live{}, postgres.ReadError(err)
	}

	if !serving.Enabled || serving.Horizon == nil {
		return model.Live{}, nil
	}

	return model.Live{Enabled: true, HorizonTD: *serving.Horizon}, nil
}

// Rows reads the served live rows of chart, oldest first; an ISO date bound of span narrows the read on ts_et.
func (l *Live) Rows(ctx context.Context, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	query, arguments := sqlLiveRows, []any{string(chart)}

	if span.From != nil && isoDate.MatchString(*span.From) {
		query, arguments = query+sqlLiveFrom, append(arguments, *span.From)
	}

	if span.To != nil && isoDate.MatchString(*span.To) {
		query, arguments = query+sqlLiveTo, append(arguments, *span.To)
	}

	var stored []struct {
		Cells string `gorm:"column:cells"`
	}

	if err := l.database.WithContext(ctx).Raw(query+sqlLiveOrder, arguments...).Scan(&stored).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	records := make([]model.LiveRecord, 0, len(stored))

	for _, row := range stored {
		cells, err := decodeCells(row.Cells)
		if err != nil {
			return nil, fmt.Errorf("live pipeline row of %s: cells: %w", chart, err)
		}

		records = append(records, model.LiveRecord{Cells: cells})
	}

	return records, nil
}

// decodeCells reads the cells object: a string stays as is, null is "", any other JSON value keeps its JSON text.
func decodeCells(text string) (map[string]string, error) {
	raw := map[string]json.RawMessage{}
	if err := json.Unmarshal([]byte(text), &raw); err != nil {
		return nil, err
	}

	cells := make(map[string]string, len(raw))

	for key, value := range raw {
		var plain string

		switch {
		case string(value) == "null":
			cells[key] = ""
		case json.Unmarshal(value, &plain) == nil:
			cells[key] = plain
		default:
			cells[key] = string(value)
		}
	}

	return cells, nil
}
