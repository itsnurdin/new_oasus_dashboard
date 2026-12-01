package dto

import (
	"strconv"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// ToFilter maps the list query onto the service filter.
func ToFilter(query ListQuery) service.Filter {
	return service.Filter{Zone: query.Zone, DateFilter: query.DateFilter, Pair: query.Pair}
}

// ToGroupFilter maps the grouped and winners query onto the service filter.
func ToGroupFilter(query GroupQuery) service.Filter {
	return service.Filter{Zone: query.Zone, DateFilter: query.DateFilter}
}

// ToListResponse maps the list view.
func ToListResponse(records []model.Record) ListResponse {
	data := make([]RecordResponse, 0, len(records))
	for _, record := range records {
		data = append(data, RecordResponse{
			ID: record.ID, Timestamp: response.ISOTimePtr(record.Timestamp), Date: response.ISODatePtr(record.Date),
			Pair: record.Pair, StoryAction: record.StoryAction, Type: record.Type, Zone: record.Zone,
			DetectionZone: record.DetectionZone, Status: record.Status, Pips: response.FloatPtr(record.Pips),
			AqNum: response.FloatPtr(record.AqNum), AqType: record.AqType, Action: record.Action,
			Glossary: record.Glossary, CreatedAt: response.ISOTimePtr(record.CreatedAt),
			MaxCap: maxCapOf(record, false), MaxCapCum: maxCapOf(record, true),
		})
	}

	return ListResponse{Success: true, Count: len(data), Data: data}
}

// ToGroupedResponse maps the grouped view.
func ToGroupedResponse(groups []service.PairGroup) GroupedResponse {
	data := make([]PairGroupResponse, 0, len(groups))

	for _, group := range groups {
		records := make([]GroupedRecordResponse, 0, len(group.Records))
		for _, record := range group.Records {
			records = append(records, GroupedRecordResponse{
				ID: record.ID, Timestamp: response.ISOTimePtr(record.Timestamp), Date: response.ISODatePtr(record.Date),
				StoryAction: record.StoryAction, Type: record.Type, DetectionZone: record.DetectionZone,
				Status: record.Status, Pips: response.FloatPtr(record.Pips), AqNum: response.FloatPtr(record.AqNum),
				AqType: record.AqType, Action: record.Action, Glossary: record.Glossary,
				MaxCap: maxCapOf(record, false), MaxCapCum: maxCapOf(record, true),
			})
		}

		data = append(data, PairGroupResponse{
			Pair: group.Pair, Zone: group.Zone, Records: records, Status: group.Status, Count: len(records),
		})
	}

	return GroupedResponse{Success: true, PairsCount: len(data), Data: data}
}

// ToWinnersResponse maps the legacy winners view.
func ToWinnersResponse(winners []service.Winner) WinnersResponse {
	data := make([]WinnerResponse, 0, len(winners))

	for _, winner := range winners {
		head := winner.Head
		children := make([]ChildResponse, 0, len(winner.Children))

		for _, child := range winner.Children {
			history := make([]HistoryResponse, 0, len(child.History))
			for _, row := range child.History {
				history = append(history, HistoryResponse{
					Zone: detectionOrZone(row), Time: clockTime(row.Timestamp), Pips: pipsOrZero(row.Pips),
					AqNum: response.FloatPtr(row.AqNum), AqType: row.AqType, Action: row.Action, Glossary: row.Glossary,
				})
			}

			children = append(children, ChildResponse{Pair: child.Pair, Status: child.Status, History: history})
		}

		data = append(data, WinnerResponse{
			ID: "winner-" + strconv.FormatInt(head.ID, 10), Date: response.ISODatePtr(head.Date),
			Timestamp: clockTime(head.Timestamp), Pair: head.Pair, StoryAction: head.StoryAction, Domain: head.Type,
			Zone: head.Zone, Status: head.Status, Pips: pipsOrZero(head.Pips), Glossary: head.Glossary, Children: children,
		})
	}

	return WinnersResponse{Success: true, WinnersCount: len(data), Data: data}
}

// ToZonesResponse maps the zones view.
func ToZonesResponse(zones []model.ZoneCount) ZonesResponse {
	data := make([]ZoneResponse, 0, len(zones))
	for _, zone := range zones {
		data = append(data, ZoneResponse{Zone: zone.Zone, Count: zone.Count})
	}

	return ZonesResponse{Success: true, Zones: data}
}

// ToDatesResponse maps the dates view.
func ToDatesResponse(dates []time.Time) DatesResponse {
	data := make([]string, 0, len(dates))
	for _, date := range dates {
		data = append(data, response.ISODate(date))
	}

	return DatesResponse{Success: true, Dates: data}
}

// maxCapOf is the Max CAP member of a record: absent when the table has no columns, else a number or null.
func maxCapOf(record model.Record, cumulative bool) response.OptionalFloat {
	if record.MaxCap == nil {
		return response.OptionalFloat{}
	}

	if cumulative {
		return response.NullableFloat(record.MaxCap.Cumulative)
	}

	return response.NullableFloat(record.MaxCap.Value)
}

// detectionOrZone is v1 `detection_zone or zone`: an empty detection zone falls back to the zone.
func detectionOrZone(row model.Record) *string {
	if row.DetectionZone != nil && *row.DetectionZone != "" {
		return row.DetectionZone
	}

	return row.Zone
}

// pipsOrZero is v1 `float(pips) if pips is not None else 0`: a Python float, or the integer 0.
func pipsOrZero(pips *float64) any {
	if pips == nil {
		return 0
	}

	return response.Float(*pips)
}

func clockTime(t *time.Time) *string {
	if t == nil {
		return nil
	}

	text := response.ClockTime(*t)

	return &text
}
