import type { AxiosInstance } from 'axios';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { nonDefaultZone } from '@/lib/trading-day';
import { routes } from '@/routes';
import { pipelineAllWireSchema, pipelineLiveStatusWireSchema } from '@/schemas/pipeline';
import type { PipelineAll, PipelineLiveStatus, PipelineRange } from '@/types/pipeline';
import { toPipelineAll, toPipelineLiveStatus } from './mappers';

/** Transport-agnostic request of all six charts' CSV rows in one date range. */
export async function requestPipelineAll(
	http: AxiosInstance,
	range: PipelineRange,
): Promise<PipelineAll> {
	const limit = Math.min(Math.max(1, Math.trunc(range.limit)), PIPELINE_MAX_LIMIT);
	const zone = nonDefaultZone(range.zone);
	const response = await http.get<unknown>(routes.api.pipeline.all, {
		params: {
			date_from: range.from,
			date_to: range.to,
			limit,
			...(zone === undefined ? {} : { zone }),
		},
	});
	return toPipelineAll(parseWire(pipelineAllWireSchema, response.data, 'pipeline rows'), {
		...range,
		limit,
	});
}

/** D-48: live Single Story status (v2) of one zone; Zone 1 / none sends no parameter. A 503 (live ledger not installed) reaches the caller as an axios error. */
export async function requestPipelineLiveStatus(
	http: AxiosInstance,
	zone?: string | null,
): Promise<PipelineLiveStatus> {
	const active = nonDefaultZone(zone);
	const response =
		active === undefined
			? await http.get<unknown>(routes.api.pipeline.liveStatus)
			: await http.get<unknown>(routes.api.pipeline.liveStatus, { params: { zone: active } });
	return toPipelineLiveStatus(
		parseWire(pipelineLiveStatusWireSchema, response.data, 'pipeline live status'),
		zone,
	);
}
