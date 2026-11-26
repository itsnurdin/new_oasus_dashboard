// Package service holds the Pipeline Data rules of FastAPI pipeline.py: alias lookup, stripped values, the
// time[:10] string date filter, time ASC sort, then the cap.
package service

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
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

// Service serves the Pipeline Data rows.
type Service struct {
	repository Repository
	allColumns bool
}

// New returns a Service; allColumns appends every other CSV column after the 13 display columns.
func New(repository Repository, allColumns bool) *Service {
	return &Service{repository: repository, allColumns: allColumns}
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

// Rows returns the rows of chart inside span, oldest first, at most limit.
func (s *Service) Rows(ctx context.Context, chart model.Chart, span model.Range, limit int, columns []string) ([]model.Row, error) {
	table, err := s.repository.Read(ctx, chart)
	if err != nil || !table.Exists {
		return []model.Row{}, err
	}

	index := headerIndex(table.Header)
	unique := uniqueColumns(columns)
	rows := make([]model.Row, 0, len(table.Records))

	for _, record := range table.Records {
		at := field(record, index, "time")
		if at == "" || !inRange(prefix(at, dateLength), span) {
			continue
		}

		values := make([]string, len(unique))
		for position, column := range unique {
			values[position] = field(record, index, column)
		}

		rows = append(rows, model.Row{Columns: unique, Values: values})
	}

	// Some files are not chronological (poly-ETH arrives newest first): sort, then cap, so the start of the range stays.
	slices.SortStableFunc(rows, func(left, right model.Row) int {
		return strings.Compare(left.Value("time"), right.Value("time"))
	})

	return rows[:min(limit, len(rows))], nil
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
