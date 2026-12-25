// Package service holds the Set Story read rules: the trading-day window, the gsheet chart order, the empty-chart fill
// and the pair status. They are ported line by line from the FastAPI sst.py so the v1 bodies stay the same.
package service

import (
	"context"
	"slices"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/zone"
)

// DefaultZone is the zone a request without zone reads (together with the legacy rows of the empty zone): a missing
// zone never means "all zones", otherwise the rows of Zone 2 would leak into every zone-less caller.
const DefaultZone = zone.One

// Filter is the parsed request filter of the list and grouped views. Empty strings do not filter.
type Filter struct {
	Zone       string
	DateFilter string
	Pair       string
}

// PairGroup is one chart of the grouped view.
type PairGroup struct {
	Pair    string
	Zone    *string
	Records []model.Record
	Status  string
}

// Service serves the Set Story reads.
type Service struct {
	repository Repository
}

// New returns a Service over repository.
func New(repository Repository) *Service {
	return &Service{repository: repository}
}

// List returns every row the filter selects, newest first with id DESC as tie-break.
func (s *Service) List(ctx context.Context, filter Filter) ([]model.Record, error) {
	window, err := TradingWindow(filter.Zone, filter.DateFilter)
	if err != nil {
		return nil, err
	}

	return s.repository.Records(ctx, RecordQuery{
		Zone: zoneOrDefault(filter.Zone), Window: window, Pair: filter.Pair, Order: OrderNewestFirst, WithCreatedAt: true,
	})
}

// Grouped returns the rows per chart. All six charts are always present, in gsheet order; a chart without rows has
// no records and status "None" ("nothing hide": the page still shows it with "No data").
func (s *Service) Grouped(ctx context.Context, filter Filter) ([]PairGroup, error) {
	window, err := TradingWindow(filter.Zone, filter.DateFilter)
	if err != nil {
		return nil, err
	}

	records, err := s.repository.Records(ctx, RecordQuery{Zone: zoneOrDefault(filter.Zone), Window: window, Order: OrderByPairNewestFirst})
	if err != nil {
		return nil, err
	}

	return groupByPair(records, filter.Zone), nil
}

// Zones returns every non-empty zone with its row count.
func (s *Service) Zones(ctx context.Context) ([]model.ZoneCount, error) {
	return s.repository.Zones(ctx)
}

// Dates returns the distinct days of the rows of zone, newest first: calendar dates for Zone 1, trading days for every other zone
// and 3 (D-56). An empty zone is DefaultZone.
func (s *Service) Dates(ctx context.Context, zone string) ([]time.Time, error) {
	return s.repository.Dates(ctx, zoneOrDefault(zone))
}

// zoneOrDefault resolves a missing zone to DefaultZone; any explicit value is kept as sent (no trim, no case folding).
func zoneOrDefault(zone string) string {
	if zone == "" {
		return DefaultZone
	}

	return zone
}

// groupByPair groups rows already ordered by pair, newest first, fills the missing charts and sorts by PairOrder.
func groupByPair(records []model.Record, zone string) []PairGroup {
	groups := make([]PairGroup, 0, len(model.PairOrder))
	index := map[string]int{}

	for _, record := range records {
		position, seen := index[record.Pair]
		if !seen {
			position = len(groups)
			index[record.Pair] = position
			groups = append(groups, PairGroup{Pair: record.Pair, Zone: record.Zone})
		}

		groups[position].Records = append(groups[position].Records, record)
	}

	for _, pair := range model.PairOrder {
		if _, seen := index[pair]; !seen {
			emptyZone := zone
			groups = append(groups, PairGroup{Pair: pair, Zone: &emptyZone, Records: []model.Record{}})
		}
	}

	for position := range groups {
		groups[position].Status = latestStatus(groups[position].Records)
	}

	slices.SortStableFunc(groups, func(left, right PairGroup) int {
		return pairRank(left.Pair) - pairRank(right.Pair)
	})

	return groups
}

// latestStatus is the status of the newest row that carries one; rows arrive newest first.
func latestStatus(records []model.Record) string {
	for _, record := range records {
		if record.HasStatus() {
			return *record.Status
		}
	}

	return model.StatusNone
}

// pairRank is the gsheet position of pair; an unknown pair sorts after the six charts.
func pairRank(pair string) int {
	if rank := slices.Index(model.PairOrder, pair); rank >= 0 {
		return rank
	}

	return len(model.PairOrder)
}
