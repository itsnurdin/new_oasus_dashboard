package handler

import (
	"context"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

func (h *Handler) routes() []route.Route {
	return []route.Route{
		route.Read(route.Spec{
			Path: "/", ID: "listSst", Summary: "List Set Story rows",
			Description: "Every column of every row the filters select, ORDER BY timestamp DESC, id DESC. " +
				"The trailing slash is part of the v1 path.",
		}, route.QueryBind[dto.ListQuery](), func(ctx context.Context, query dto.ListQuery) (dto.ListResponse, error) {
			records, err := h.service.List(ctx, dto.ToFilter(query))
			if err != nil {
				return dto.ListResponse{}, err
			}

			return dto.ToListResponse(records), nil
		}),
		route.Read(route.Spec{
			Path: "/grouped", ID: "listSstGrouped", Summary: "Set Story rows per chart",
			Description: "Always the six charts in gsheet order (peth, pbtc, fxeth, fxbtc, aeth, abtc); a chart without rows " +
				"has records [], count 0 and status \"None\". status is the newest row status that is not \"None\".",
		}, route.QueryBind[dto.GroupQuery](), func(ctx context.Context, query dto.GroupQuery) (dto.GroupedResponse, error) {
			groups, err := h.service.Grouped(ctx, dto.ToGroupFilter(query))
			if err != nil {
				return dto.GroupedResponse{}, err
			}

			return dto.ToGroupedResponse(groups), nil
		}),
		route.Read(route.Spec{
			Path: "/winners", ID: "listSstWinners", Summary: "Legacy Type 1 winners view",
			Description: "v1 rule kept for parity: status LIKE '%Winner%' or eGVA/isoeGVA. No System C status matches it (D8).",
			Documented:  new(dto.WinnersDocumented),
		}, route.QueryBind[dto.GroupQuery](), func(ctx context.Context, query dto.GroupQuery) (dto.WinnersResponse, error) {
			winners, err := h.service.Winners(ctx, dto.ToGroupFilter(query))
			if err != nil {
				return dto.WinnersResponse{}, err
			}

			return dto.ToWinnersResponse(winners), nil
		}),
		route.Read(route.Spec{
			Path: "/zones", ID: "listSstZones", Summary: "Zones with their row counts",
		}, route.BindNothing, func(ctx context.Context, _ route.NoInput) (dto.ZonesResponse, error) {
			zones, err := h.service.Zones(ctx)
			if err != nil {
				return dto.ZonesResponse{}, err
			}

			return dto.ToZonesResponse(zones), nil
		}),
		route.Read(route.Spec{
			Path: "/dates", ID: "listSstDates", Summary: "Days that hold rows",
			Description: "Distinct days of the rows of the zone, newest first: the stored column date for Zone 1 (calendar dates), trading " +
				"days of the zone computed from timestamp for Zone 2 and Zone 3. A missing zone means " +
				"Zone 1 plus the legacy rows with zone '' (not all zones); an unknown zone answers dates [] apart from the legacy zone '' rows.",
		}, route.QueryBind[dto.DatesQuery](), func(ctx context.Context, query dto.DatesQuery) (dto.DatesResponse, error) {
			dates, err := h.service.Dates(ctx, query.Zone)
			if err != nil {
				return dto.DatesResponse{}, err
			}

			return dto.ToDatesResponse(dates), nil
		}),
	}
}
