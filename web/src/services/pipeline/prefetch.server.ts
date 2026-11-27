import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { PIPELINE_STALE_TIME } from '@/config/cache';
import { axiosServer } from '@/lib/axios/server';
import type { PipelineRange } from '@/types/pipeline';
import { pipelineQueryKeys } from './query-keys';
import { requestPipelineAll } from './requests';

/** Server prefetch of /pipeline. Skipped for an inverted range (the client sends no request either). */
export async function prefetchPipeline(
	queryClient: QueryClient,
	range: PipelineRange,
): Promise<void> {
	if (range.from > range.to) return;
	await queryClient.prefetchQuery({
		queryKey: pipelineQueryKeys.range(range),
		queryFn: () => requestPipelineAll(axiosServer, range),
		staleTime: PIPELINE_STALE_TIME,
	});
}
