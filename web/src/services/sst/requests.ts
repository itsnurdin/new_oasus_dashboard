import type { AxiosInstance } from 'axios';
import { parseWire } from '@/lib/api/parse';
import { routes } from '@/routes';
import {
	type SstList,
	sstDatesSchema,
	sstGroupedSchema,
	sstListSchema,
	sstZonesSchema,
} from '@/schemas/sst';
import { toSetStoryCharts, toTradingDayOptions, toZoneOptions } from './mappers';
import type { SstListParams } from './query-keys';
import type { SetStoryChart, SstDayParams, TradingDayOption, ZoneOption } from './types';
import { type SstWinners, sstWinnersSchema } from './winners-schema';

/**
 * Transport-agnostic requests of the sst service. The browser hooks pass `axiosClient` (same-origin
 * BFF); server prefetch passes `axiosServer`. Both produce the same domain data under the same
 * query key, so a dehydrated prefetch is reused by the client without a second request.
 * Query parameter names are the FastAPI v1 ones (`date_filter`, `zone`, `pair`).
 */
function dayQuery(params: SstDayParams): Record<string, string> {
	return { date_filter: params.day, zone: params.zone };
}

export async function requestSstDates(http: AxiosInstance): Promise<TradingDayOption[]> {
	const response = await http.get<unknown>(routes.api.sst.dates);
	return toTradingDayOptions(parseWire(sstDatesSchema, response.data, 'sst dates'));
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
