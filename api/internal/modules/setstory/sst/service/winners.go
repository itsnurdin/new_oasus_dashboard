package service

import (
	"context"
	"slices"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
)

// Winner is one row of the legacy Type 1 view with every chart's history in its zone and window.
//
// The v1 rule selects status LIKE '%Winner%' or status IN ('eGVA','isoeGVA'), which no System C status matches
// (the September 2026 days answer zero winners). It is ported unchanged for parity; redefining it is decision D8.
type Winner struct {
	Head     model.Record
	Children []ChildGroup
}

// ChildGroup is one chart's history under a winner.
type ChildGroup struct {
	Pair    string
	Status  string
	History []model.Record
}

// Winners returns one winner per pair and, for each, the rows of its zone in the same window grouped per chart.
func (s *Service) Winners(ctx context.Context, filter Filter) ([]Winner, error) {
	window, err := TradingWindow(filter.Zone, filter.DateFilter)
	if err != nil {
		return nil, err
	}

	heads, err := s.repository.WinnerHeads(ctx, zoneOrDefault(filter.Zone), window)
	if err != nil {
		return nil, err
	}

	winners := make([]Winner, 0, len(heads))

	for _, head := range heads {
		zone := ""
		if head.Zone != nil {
			zone = *head.Zone
		}

		rows, err := s.repository.WinnerChildren(ctx, zone, window)
		if err != nil {
			return nil, err
		}

		winners = append(winners, Winner{Head: head, Children: childGroups(rows)})
	}

	return winners, nil
}

// childGroups groups rows ordered by pair, oldest first; a chart's status is its newest row that carries one.
func childGroups(rows []model.Record) []ChildGroup {
	groups := []ChildGroup{}
	index := map[string]int{}

	for _, row := range rows {
		position, seen := index[row.Pair]
		if !seen {
			position = len(groups)
			index[row.Pair] = position
			groups = append(groups, ChildGroup{Pair: row.Pair, Status: model.StatusNone})
		}

		if row.HasStatus() {
			groups[position].Status = *row.Status
		}

		groups[position].History = append(groups[position].History, row)
	}

	slices.SortStableFunc(groups, func(left, right ChildGroup) int {
		return pairRank(left.Pair) - pairRank(right.Pair)
	})

	return groups
}
