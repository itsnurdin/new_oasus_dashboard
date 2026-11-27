import type { AxiosInstance } from 'axios';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { routes } from '@/routes';
import { pipelineAllWireSchema } from '@/schemas/pipeline';
import type { PipelineAll, PipelineRange } from '@/types/pipeline';
import { toPipelineAll } from './mappers';

/** Transport-agnostic request of all six charts' CSV rows in one date range. */
export async function requestPipelineAll(
	http: AxiosInstance,
	range: PipelineRange,
): Promise<PipelineAll> {
	const limit = Math.min(Math.max(1, Math.trunc(range.limit)), PIPELINE_MAX_LIMIT);
	const response = await http.get<unknown>(routes.api.pipeline.all, {
		params: { date_from: range.from, date_to: range.to, limit },
	});
	return toPipelineAll(parseWire(pipelineAllWireSchema, response.data, 'pipeline rows'), {
		...range,
		limit,
	});
}
