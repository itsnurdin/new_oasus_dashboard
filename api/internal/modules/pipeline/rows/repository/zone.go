package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// zoneSource names one of the two zone-keyed relations; the request never supplies a relation name.
type zoneSource uint8

const (
	sourceReleased zoneSource = iota + 1
	sourceLive
)

// zoneRelations is the compile-time allow-list source -> schema-qualified view (migration P3_038). A relation name is
// never built from request input; only the zone, the chart and the ISO dates are bound as parameters.
var zoneRelations = map[zoneSource]string{
	sourceReleased: "oasus.pipeline_v1_row_zone",
	sourceLive:     "oasus_v1.pipeline_live_row_zone",
}

// sqlUndefinedTable is the SQLSTATE of a relation that does not exist (the zone ledger is not installed).
const sqlUndefinedTable = "42P01"

// The select lists differ: the released view carries the header and the cells as parallel arrays, the live view the
// cells as a JSON object. Orders: file order (part, row_no) for released rows, ledger order for live rows.
const (
	selectReleased = `SELECT array_to_json(header)::text AS header, array_to_json(cells)::text AS cells FROM `
	selectLive     = `SELECT cells::text AS cells FROM `

	whereZoneChart = ` WHERE chart = ? AND zone = ?`

	orderReleased = ` ORDER BY ts_et, part, row_no`
	orderLive     = ` ORDER BY ts_et, seq, run_id`
)

// Zones is the GORM-backed read access to the zone-keyed Single Story views. It never writes.
type Zones struct {
	database *gorm.DB
}

// NewZones returns a Zones over database.
func NewZones(database *gorm.DB) *Zones {
	return &Zones{database: database}
}

// buildZoneRows builds the SELECT of source for one zone and chart. An ISO date bound of span narrows the read on
// ts_et; any other v1 date text is filtered in the service only.
func buildZoneRows(source zoneSource, zone string, chart model.Chart, span model.Range) (string, []any, error) {
	relation, ok := zoneRelations[source]
	if !ok {
		return "", nil, fmt.Errorf("unknown zone source %d", source)
	}

	selection, order := selectReleased, orderReleased
	if source == sourceLive {
		selection, order = selectLive, orderLive
	}

	query, arguments := selection+relation+whereZoneChart, []any{string(chart), zone}

	if span.From != nil && isoDate.MatchString(*span.From) {
		query, arguments = query+sqlLiveFrom, append(arguments, *span.From)
	}

	if span.To != nil && isoDate.MatchString(*span.To) {
		query, arguments = query+sqlLiveTo, append(arguments, *span.To)
	}

	return query + order, arguments, nil
}

// ReleasedRows reads the released rows of chart in zone, oldest first.
func (z *Zones) ReleasedRows(ctx context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	statement, arguments, err := buildZoneRows(sourceReleased, zone, chart, span)
	if err != nil {
		return nil, err
	}

	var stored []struct {
		Header string `gorm:"column:header"`
		Cells  string `gorm:"column:cells"`
	}

	if err := z.database.WithContext(ctx).Raw(statement, arguments...).Scan(&stored).Error; err != nil {
		return nil, zoneReadError(err)
	}

	records := make([]model.LiveRecord, 0, len(stored))

	for _, row := range stored {
		cells, err := zipCells(row.Header, row.Cells)
		if err != nil {
			return nil, fmt.Errorf("released pipeline row of %s in %q: %w", chart, zone, err)
		}

		records = append(records, model.LiveRecord{Cells: cells})
	}

	return records, nil
}

// LiveRows reads the served live rows of chart in zone, oldest first.
func (z *Zones) LiveRows(ctx context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	statement, arguments, err := buildZoneRows(sourceLive, zone, chart, span)
	if err != nil {
		return nil, err
	}

	var stored []struct {
		Cells string `gorm:"column:cells"`
	}

	if err := z.database.WithContext(ctx).Raw(statement, arguments...).Scan(&stored).Error; err != nil {
		return nil, zoneReadError(err)
	}

	records := make([]model.LiveRecord, 0, len(stored))

	for _, row := range stored {
		cells, err := decodeCells(row.Cells)
		if err != nil {
			return nil, fmt.Errorf("live pipeline row of %s in %q: cells: %w", chart, zone, err)
		}

		records = append(records, model.LiveRecord{Cells: cells})
	}

	return records, nil
}

// zoneReadError maps a missing view to model.ErrZoneLedgerMissing and classifies every other failure like any read.
func zoneReadError(err error) error {
	if pgError, ok := errors.AsType[*pgconn.PgError](err); ok && pgError.Code == sqlUndefinedTable {
		return model.ErrZoneLedgerMissing
	}

	return postgres.ReadError(err)
}

// zipCells maps the header and the cells of a released row (JSON arrays of text, null for a missing cell) onto one
// cell map. A repeated header keeps its last value, as a CSV reader does; a short row leaves the rest empty.
func zipCells(header, cells string) (map[string]string, error) {
	var names []string
	if err := json.Unmarshal([]byte(header), &names); err != nil {
		return nil, fmt.Errorf("header: %w", err)
	}

	var values []*string
	if err := json.Unmarshal([]byte(cells), &values); err != nil {
		return nil, fmt.Errorf("cells: %w", err)
	}

	zipped := make(map[string]string, len(names))

	for position, name := range names {
		zipped[name] = ""

		if position < len(values) && values[position] != nil {
			zipped[name] = *values[position]
		}
	}

	return zipped, nil
}
