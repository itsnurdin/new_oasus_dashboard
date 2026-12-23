// Package repository reads table sst through parameterised Raw().Scan() SELECTs. It never writes.
package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Repository is the GORM-backed read access to sst.
type Repository struct {
	database *gorm.DB
	maxCap   *columnProbe
}

var _ service.Repository = (*Repository)(nil)

// New returns a Repository over database.
func New(database *gorm.DB) *Repository {
	repository := &Repository{database: database}
	repository.maxCap = newColumnProbe(repository.maxCapColumnsExist)

	return repository
}

// recordRow is the scan target; numeric columns arrive as float8 and the TEXT[] glossary as JSON text.
type recordRow struct {
	ID            int64      `gorm:"column:id"`
	Timestamp     *time.Time `gorm:"column:timestamp"`
	Date          *time.Time `gorm:"column:date"`
	Pair          string     `gorm:"column:pair"`
	StoryAction   *string    `gorm:"column:story_action"`
	Type          *string    `gorm:"column:type"`
	Zone          *string    `gorm:"column:zone"`
	DetectionZone *string    `gorm:"column:detection_zone"`
	Status        *string    `gorm:"column:status"`
	Pips          *float64   `gorm:"column:pips"`
	AqNum         *float64   `gorm:"column:aq_num"`
	AqType        *string    `gorm:"column:aq_type"`
	Action        *string    `gorm:"column:action"`
	GlossaryJSON  *string    `gorm:"column:glossary_json"`
	CreatedAt     *time.Time `gorm:"column:created_at"`
	MaxCap        *float64   `gorm:"column:max_cap"`
	MaxCapCum     *float64   `gorm:"column:max_cap_cum"`
	// hasMaxCap is set after the scan: the columns were selected, so a nil value is NULL, not absent.
	hasMaxCap bool
}

// Records reads the rows query selects.
func (r *Repository) Records(ctx context.Context, query service.RecordQuery) ([]model.Record, error) {
	withMaxCap, err := r.maxCap.Has(ctx)
	if err != nil {
		return nil, err
	}

	query.WithMaxCap = withMaxCap
	statement, args := buildRecords(query)

	return r.scanRecords(ctx, statement, args, withMaxCap)
}

// WinnerHeads reads one winner row per pair.
func (r *Repository) WinnerHeads(ctx context.Context, zone string, window *service.Window) ([]model.Record, error) {
	statement, args := buildWinnerHeads(zone, window)

	return r.scanRecords(ctx, statement, args, false)
}

// WinnerChildren reads the rows of zone in window, by pair then oldest first.
func (r *Repository) WinnerChildren(ctx context.Context, zone string, window *service.Window) ([]model.Record, error) {
	statement, args := buildWinnerChildren(zone, window)

	return r.scanRecords(ctx, statement, args, false)
}

// Zones counts the rows of every non-empty zone.
func (r *Repository) Zones(ctx context.Context) ([]model.ZoneCount, error) {
	var rows []struct {
		Zone  string `gorm:"column:zone"`
		Count int64  `gorm:"column:count"`
	}

	if err := r.database.WithContext(ctx).Raw(sqlZones).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	zones := make([]model.ZoneCount, 0, len(rows))
	for _, scanned := range rows {
		zones = append(zones, model.ZoneCount{Zone: scanned.Zone, Count: scanned.Count})
	}

	return zones, nil
}

// Dates lists the distinct days of zone (and of the legacy empty zone), newest first (see buildDates).
func (r *Repository) Dates(ctx context.Context, zone string) ([]time.Time, error) {
	var rows []struct {
		Date time.Time `gorm:"column:date"`
	}

	statement, args := buildDates(zone)
	if err := r.database.WithContext(ctx).Raw(statement, args...).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	dates := make([]time.Time, 0, len(rows))
	for _, scanned := range rows {
		dates = append(dates, scanned.Date)
	}

	return dates, nil
}

func (r *Repository) scanRecords(ctx context.Context, statement string, args []any, hasMaxCap bool) ([]model.Record, error) {
	var rows []recordRow
	if err := r.database.WithContext(ctx).Raw(statement, args...).Scan(&rows).Error; err != nil {
		return nil, postgres.ReadError(err)
	}

	records := make([]model.Record, 0, len(rows))

	for _, scanned := range rows {
		scanned.hasMaxCap = hasMaxCap

		record, err := toRecord(scanned)
		if err != nil {
			return nil, err
		}

		records = append(records, record)
	}

	return records, nil
}

func toRecord(scanned recordRow) (model.Record, error) {
	glossary := []*string{}

	if scanned.GlossaryJSON != nil {
		if err := json.Unmarshal([]byte(*scanned.GlossaryJSON), &glossary); err != nil {
			return model.Record{}, fmt.Errorf("decoding glossary of sst row %d: %w", scanned.ID, err)
		}

		if glossary == nil {
			glossary = []*string{}
		}
	}

	var maxCap *model.MaxCap
	if scanned.hasMaxCap {
		maxCap = &model.MaxCap{Value: scanned.MaxCap, Cumulative: scanned.MaxCapCum}
	}

	return model.Record{
		ID: scanned.ID, Timestamp: scanned.Timestamp, Date: scanned.Date, Pair: scanned.Pair,
		StoryAction: scanned.StoryAction, Type: scanned.Type, Zone: scanned.Zone, DetectionZone: scanned.DetectionZone,
		Status: scanned.Status, Pips: scanned.Pips, AqNum: scanned.AqNum, AqType: scanned.AqType, Action: scanned.Action,
		Glossary: glossary, CreatedAt: scanned.CreatedAt, MaxCap: maxCap,
	}, nil
}
