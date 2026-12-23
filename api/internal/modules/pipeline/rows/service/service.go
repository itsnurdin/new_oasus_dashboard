// Package service holds the Pipeline Data rules of FastAPI pipeline.py: alias lookup, stripped values, the
// time[:10] string date filter, time ASC sort, then the cap. Go API, D-48: while the live Single Story switch is on,
// the trading days above its horizon come from the live ledger (view pipeline_live_row) instead of the CSV files.
package service

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

const (
	// DefaultLimit is the v1 Query default of limit.
	DefaultLimit = 500
	// MaxLimit is the v1 Query le bound of limit (dto binding enforces it).
	MaxLimit = 5000

	dateLength = 10
)

// Repository is the CSV access the Service needs.
type Repository interface {
	// Read returns the parsed file of chart; Exists is false when it is absent.
	Read(ctx context.Context, chart model.Chart) (model.Table, error)
}

// LiveRepository is the live Single Story ledger access (views of migration P3_032), SELECT only.
type LiveRepository interface {
	// Serving reads the switch and the horizon; a ledger that is not installed reads as switched off.
	Serving(ctx context.Context) (model.Live, error)
	// Rows reads the served live rows of chart (trading day above the horizon, not withdrawn), oldest first, seq
	// order inside a minute; span may narrow the read, the service still applies the v1 filter.
	Rows(ctx context.Context, chart model.Chart, span model.Range) ([]model.LiveRecord, error)
}

// ZoneRepository is the SELECT-only access to the zone-keyed Single Story rows of a zone other than the default one
// (views oasus.pipeline_v1_row_zone and oasus_v1.pipeline_live_row_zone). Both reads return the cells keyed by their
// column name, oldest first; a view that is not installed answers model.ErrZoneLedgerMissing.
type ZoneRepository interface {
	// ReleasedRows reads the released rows of chart in zone, the counterpart of the CSV file of the default zone.
	ReleasedRows(ctx context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error)
	// LiveRows reads the served live rows of chart in zone (above the zone release horizon, not withdrawn).
	LiveRows(ctx context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error)
}

// Service serves the Pipeline Data rows.
type Service struct {
	repository Repository
	allColumns bool
	live       LiveRepository
	zones      ZoneRepository
	logger     *slog.Logger
}

// Option configures a Service.
type Option func(*Service)

// WithLive serves the live Single Story rows of live (D-48); logger records an unreadable switch (nil discards).
func WithLive(live LiveRepository, logger *slog.Logger) Option {
	return func(s *Service) {
		s.live = live
		if logger != nil {
			s.logger = logger
		}
	}
}

// WithZones serves the rows of every zone other than the default one from zones; logger records a ledger that is not
// installed (nil discards). Without it such a zone answers no rows, never the rows of the default zone.
func WithZones(zones ZoneRepository, logger *slog.Logger) Option {
	return func(s *Service) {
		s.zones = zones
		if logger != nil {
			s.logger = logger
		}
	}
}

// IsDefaultZone is true for the zone of every request without zone: missing, empty or exactly "Zone 1" (no trim, no
// case folding). That zone is the CSV + Zone 1 live path, byte-identical to before the zone parameter existed.
func IsDefaultZone(name string) bool {
	return zone.IsDefault(name)
}

// New returns a Service; allColumns appends every other CSV column after the 13 display columns. Without WithLive it
// serves the CSV rows only.
func New(repository Repository, allColumns bool, options ...Option) *Service {
	service := &Service{repository: repository, allColumns: allColumns, logger: slog.New(slog.DiscardHandler)}
	for _, option := range options {
		option(service)
	}

	return service
}

// Live reads the live Single Story switch once per request. No live adapter or an unreadable switch is serving off:
// the CSV answer stays exactly the v1 answer (the cause is logged, never sent).
func (s *Service) Live(ctx context.Context) (model.Live, error) {
	if s.live == nil {
		return model.Live{}, nil
	}

	live, err := s.live.Serving(ctx)
	if err != nil {
		s.logger.ErrorContext(ctx, "live Single Story switch unreadable; serving the CSV rows only",
			slog.String("error", err.Error()))

		return model.Live{}, nil
	}

	if live.HorizonTD == "" {
		return model.Live{}, nil
	}

	return live, nil
}

// ParseChart accepts one of the six chart keys, exactly as written; anything else is 404 as in v1.
func ParseChart(value string) (model.Chart, error) {
	chart := model.Chart(value)
	if !slices.Contains(model.Charts(), chart) {
		valid := make([]string, 0, len(model.Charts()))
		for _, known := range model.Charts() {
			valid = append(valid, "'"+string(known)+"'")
		}

		return "", apperror.NotFound(fmt.Sprintf("Unknown pair: %s. Valid: [%s]", value, strings.Join(valid, ", ")))
	}

	return chart, nil
}

// Columns returns the columns every row carries: the display columns, then (all-columns mode) the other columns of
// the first existing file in chart order.
func (s *Service) Columns(ctx context.Context) ([]string, error) {
	display := model.DisplayColumns()
	if !s.allColumns {
		return display, nil
	}

	for _, chart := range model.Charts() {
		table, err := s.repository.Read(ctx, chart)
		if err != nil {
			return nil, err
		}

		if !table.Exists {
			continue
		}

		for _, column := range table.Header {
			if !slices.Contains(display, column) {
				display = append(display, column)
			}
		}

		return display, nil
	}

	return display, nil
}

// Rows returns the rows of chart inside span, oldest first, at most limit. While live is enabled the CSV rows of the
// trading days above live.HorizonTD are not served and the live rows of the ledger follow the CSV rows.
func (s *Service) Rows(
	ctx context.Context, chart model.Chart, span model.Range, limit int, columns []string, live model.Live,
) ([]model.Row, error) {
	unique := uniqueColumns(columns)

	rows, err := s.csvRows(ctx, chart, span, unique, live)
	if err != nil {
		return []model.Row{}, err
	}

	if live.Enabled && s.live != nil {
		records, err := s.live.Rows(ctx, chart, span)
		if err != nil {
			return []model.Row{}, fmt.Errorf("live Single Story rows of %s: %w", chart, err)
		}

		rows = append(rows, liveRows(records, span, unique)...)
	}

	// Some files are not chronological (poly-ETH arrives newest first): sort, then cap, so the start of the range stays.
	slices.SortStableFunc(rows, func(left, right model.Row) int {
		return strings.Compare(left.Value("time"), right.Value("time"))
	})

	return rows[:min(limit, len(rows))], nil
}

// ZoneRows returns the rows of chart in zone inside span (calendar dates in every zone, not trading days: the web decides
// the owner day from whole dates), oldest first, at most limit: the released rows of the zone ledger, then its live rows,
// merged by time. The default zone is the existing path (CSV + Zone 1 live) and never reads the zone ledger. A zone
// without rows, an unknown zone, or no zone adapter answers an empty list, never the rows of the default zone.
func (s *Service) ZoneRows(
	ctx context.Context, name string, chart model.Chart, span model.Range, limit int, columns []string,
) ([]model.Row, error) {
	if IsDefaultZone(name) {
		live, err := s.Live(ctx)
		if err != nil {
			return []model.Row{}, err
		}

		return s.Rows(ctx, chart, span, limit, columns, live)
	}

	if s.zones == nil {
		return []model.Row{}, nil
	}

	unique := uniqueColumns(columns)

	released, err := s.zoneRecords(ctx, "released", chart, func() ([]model.LiveRecord, error) {
		return s.zones.ReleasedRows(ctx, name, chart, span)
	})
	if err != nil {
		return []model.Row{}, err
	}

	served, err := s.zoneRecords(ctx, "live", chart, func() ([]model.LiveRecord, error) {
		return s.zones.LiveRows(ctx, name, chart, span)
	})
	if err != nil {
		return []model.Row{}, err
	}

	rows := append(liveRows(released, span, unique), liveRows(served, span, unique)...)

	slices.SortStableFunc(rows, func(left, right model.Row) int {
		return strings.Compare(left.Value("time"), right.Value("time"))
	})

	return rows[:min(limit, len(rows))], nil
}

// zoneRecords runs one zone read. A ledger that is not installed is a source without rows (logged); any other error is
// returned, so an outage never hides rows behind a partial answer.
func (s *Service) zoneRecords(
	ctx context.Context, source string, chart model.Chart, read func() ([]model.LiveRecord, error),
) ([]model.LiveRecord, error) {
	records, err := read()
	if errors.Is(err, model.ErrZoneLedgerMissing) {
		s.logger.WarnContext(ctx, "zone Single Story ledger not installed; the zone has no rows",
			slog.String("source", source), slog.String("chart", string(chart)))

		return nil, nil
	}

	if err != nil {
		return nil, fmt.Errorf("zone Single Story %s rows of %s: %w", source, chart, err)
	}

	return records, nil
}

// csvRows reads the CSV rows of chart inside span; with live enabled a row whose trading day is above the horizon
// belongs to the live ledger and is skipped (a time without a trading day stays: nothing hide).
func (s *Service) csvRows(
	ctx context.Context, chart model.Chart, span model.Range, columns []string, live model.Live,
) ([]model.Row, error) {
	table, err := s.repository.Read(ctx, chart)
	if err != nil || !table.Exists {
		return []model.Row{}, err
	}

	index := headerIndex(table.Header)
	rows := make([]model.Row, 0, len(table.Records))

	for _, record := range table.Records {
		at := field(record, index, "time")
		if at == "" || !inRange(prefix(at, dateLength), span) {
			continue
		}

		if day := tradingDayOf(at); live.Enabled && day != "" && day > live.HorizonTD {
			continue
		}

		values := make([]string, len(columns))
		for position, column := range columns {
			values[position] = field(record, index, column)
		}

		rows = append(rows, model.Row{Columns: columns, Values: values})
	}

	return rows, nil
}

// liveRows maps the live records onto the served columns with the CSV alias and strip rules and the v1 date filter.
func liveRows(records []model.LiveRecord, span model.Range, columns []string) []model.Row {
	rows := make([]model.Row, 0, len(records))

	for _, record := range records {
		at := cell(record.Cells, "time")
		if at == "" || !inRange(prefix(at, dateLength), span) {
			continue
		}

		values := make([]string, len(columns))
		for position, column := range columns {
			values[position] = cell(record.Cells, column)
		}

		rows = append(rows, model.Row{Columns: columns, Values: values})
	}

	return rows
}

// cell returns the stripped value of the first alias of column present in cells, or "".
func cell(cells map[string]string, column string) string {
	for _, alias := range model.Aliases(column) {
		if value, ok := cells[alias]; ok {
			return strings.TrimSpace(value)
		}
	}

	return ""
}

// tradingDayOf returns D of the Zone 1 trading day [D-1 17:00 ET, D 17:00 ET) of an ET clock value as stored (D19), or
// "" when the text is no clock value.
func tradingDayOf(at string) string {
	clock, _ := zone.Of(model.DefaultZone)

	for _, layout := range []string{time.DateTime, "2006-01-02T15:04:05"} {
		if parsed, err := time.Parse(layout, at); err == nil {
			return clock.TradingDay(parsed)
		}
	}

	return ""
}

// headerIndex maps each header name to its last position, as a Python DictReader keeps the last duplicate.
func headerIndex(header []string) map[string]int {
	index := make(map[string]int, len(header))
	for position, name := range header {
		index[name] = position
	}

	return index
}

// field returns the stripped value of the first alias of column present in the header; a short record yields "".
func field(record []string, index map[string]int, column string) string {
	for _, alias := range model.Aliases(column) {
		position, ok := index[alias]
		if !ok {
			continue
		}

		if position >= len(record) {
			return ""
		}

		return strings.TrimSpace(record[position])
	}

	return ""
}

func inRange(date string, span model.Range) bool {
	if span.From != nil && *span.From != "" && date < *span.From {
		return false
	}

	return span.To == nil || *span.To == "" || date <= *span.To
}

// prefix is Python text[:n]: the first n characters, not bytes.
func prefix(text string, n int) string {
	runes := []rune(text)
	if len(runes) <= n {
		return text
	}

	return string(runes[:n])
}

// uniqueColumns drops repeated names; a Python dict comprehension keeps one key per name.
func uniqueColumns(columns []string) []string {
	unique := make([]string, 0, len(columns))
	for _, column := range columns {
		if !slices.Contains(unique, column) {
			unique = append(unique, column)
		}
	}

	return unique
}
