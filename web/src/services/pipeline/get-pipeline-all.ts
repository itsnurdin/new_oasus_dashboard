import { queryOptions, useQuery } from '@tanstack/react-query';
import { PIPELINE_STALE_TIME } from '@/config/cache';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { parseWire } from '@/lib/api/parse';
import { axiosClient } from '@/lib/axios/client';
import { routes } from '@/routes';
import { toPipelineAll } from './mappers';
import { pipelineQueryKeys } from './query-keys';
import { pipelineAllWireSchema } from './schema';
import type { PipelineAll, PipelineRange } from './types';

/** All six charts' CSV rows in one date range (no polling: the CSVs are rebuilt offline). */
export async function getPipelineAll(range: PipelineRange): Promise<PipelineAll> {
	const limit = Math.min(Math.max(1, Math.trunc(range.limit)), PIPELINE_MAX_LIMIT);
	const response = await axiosClient.get<unknown>(routes.api.pipeline.all, {
		params: { date_from: range.from, date_to: range.to, limit },
	});
	return toPipelineAll(parseWire(pipelineAllWireSchema, response.data, 'pipeline rows'), {
		...range,
		limit,
	});
}

const pipelineAllQueryOptions = (range: PipelineRange, enabled: boolean) =>
	queryOptions({
		queryKey: pipelineQueryKeys.range(range),
		queryFn: () => getPipelineAll(range),
		staleTime: PIPELINE_STALE_TIME,
		enabled,
	});

/** `enabled=false` while the range is invalid (from > to), so no request is sent. */
export function useGetPipelineAll(range: PipelineRange, enabled = true) {
	return useQuery(pipelineAllQueryOptions(range, enabled));
}
