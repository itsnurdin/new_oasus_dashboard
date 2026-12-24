import type { AxiosInstance } from 'axios';
import { parseWire } from '@/lib/api/parse';
import { nonDefaultZone } from '@/lib/trading-day';
import { routes } from '@/routes';
import {
	type SstList,
	type SstWinners,
	sstDatesSchema,
	sstGroupedSchema,
	sstListSchema,
	sstLiveStatusWireSchema,
	sstWinnersSchema,
	sstZonesSchema,
} from '@/schemas/sst';
import type {
	SetStoryChart,
	SstDayParams,
	SstListParams,
	SstLiveStatus,
	TradingDayOption,
	ZoneOption,
} from '@/types/sst';
import { toSetStoryCharts, toSstLiveStatus, toTradingDayOptions, toZoneOptions } from './mappers';

/**
 * Transport-agnostic requests of the sst service. The browser hooks pass `axiosClient` (same-origin
 * BFF); server prefetch passes `axiosServer`. Both produce the same domain data under the same
 * query key, so a dehydrated prefetch is reused by the client without a second request.
 * Query parameter names are the FastAPI v1 ones (`date_filter`, `zone`, `pair`).
 */
function dayQuery(params: SstDayParams): Record<string, string> {
	return { date_filter: params.day, zone: params.zone };
}

/** `GET /sst/dates`; a non-default `zone` lists only the days of that zone (D-h M3), Zone 1 / none sends no parameter. */
export async function requestSstDates(
	http: AxiosInstance,
	zone?: string | null,
): Promise<TradingDayOption[]> {
	const active = nonDefaultZone(zone);
	const response =
		active === undefined
			? await http.get<unknown>(routes.api.sst.dates)
			: await http.get<unknown>(routes.api.sst.dates, { params: { zone: active } });
	return toTradingDayOptions(
		parseWire(sstDatesSchema, response.data, 'sst dates'),
		undefined,
		zone,
	);
}

export async function requestSstZones(http: AxiosInstance): Promise<ZoneOption[]> {
	const response = await http.get<unknown>(routes.api.sst.zones);
	return toZoneOptions(parseWire(sstZonesSchema, response.data, 'sst zones'));
}

export async function requestSstGrouped(
	http: AxiosInstance,
	params: SstDayParams,
): Promise<SetStoryChart[]> {
	const response = await http.get<unknown>(routes.api.sst.grouped, { params: dayQuery(params) });
	return toSetStoryCharts(parseWire(sstGroupedSchema, response.data, 'sst grouped'));
}

export async function requestSstList(http: AxiosInstance, params: SstListParams): Promise<SstList> {
	const query: Record<string, string> = {};
	if (params.day) query.date_filter = params.day;
	if (params.zone) query.zone = params.zone;
	if (params.pair) query.pair = params.pair;
	const response = await http.get<unknown>(routes.api.sst.list, { params: query });
	return parseWire(sstListSchema, response.data, 'sst list');
}

export async function requestSstWinners(
	http: AxiosInstance,
	params: SstDayParams,
): Promise<SstWinners> {
	const response = await http.get<unknown>(routes.api.sst.winners, { params: dayQuery(params) });
	return parseWire(sstWinnersSchema, response.data, 'sst winners');
}

/** D54: live trading-day status (v2, P3) of one zone; Zone 1 / none sends no parameter. A 503 (live ledger not installed) reaches the caller as an axios error. */
export async function requestSstLiveStatus(
	http: AxiosInstance,
	zone?: string | null,
): Promise<SstLiveStatus> {
	const active = nonDefaultZone(zone);
	const response =
		active === undefined
			? await http.get<unknown>(routes.api.sst.liveStatus)
			: await http.get<unknown>(routes.api.sst.liveStatus, { params: { zone: active } });
	return toSstLiveStatus(
		parseWire(sstLiveStatusWireSchema, response.data, 'sst live status'),
		zone,
	);
}
