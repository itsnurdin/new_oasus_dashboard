'use client';

import { useQueries } from '@tanstack/react-query';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { withActiveZone } from '@/services/sst/mappers';
import type { PipelineChunkPart } from '@/types/pipeline';
import { pipelineAllQueryOptions } from './get-pipeline-all';

/**
 * The pipeline rows of fixed calendar chunks (`lib/pipeline-chunks.ts`), one cached query per chunk under the same key
 * as any other page that asks for that date range (and zone: the zone is part of the key only when it is not Zone 1). Used to find the MC start of a record (D44); a failing chunk shows
 * its own notice there, so the global error toast is skipped.
 */
export function useGetPipelineChunks(
	chunks: readonly { from: string; to: string }[],
	enabled: boolean,
	zone?: string | null,
): readonly PipelineChunkPart[] {
	return useQueries({
		queries: chunks.map((chunk) => ({
			...pipelineAllQueryOptions(
				withActiveZone({ from: chunk.from, to: chunk.to, limit: PIPELINE_MAX_LIMIT }, zone),
				enabled,
			),
			meta: { skipGlobalErrorToast: true },
		})),
		combine: (results) =>
			results.map(
				(result, index): PipelineChunkPart => ({
					from: chunks[index].from,
					to: chunks[index].to,
					data: result.data,
					isPending: result.isPending,
					isError: result.isError,
					error: result.error,
				}),
			),
	});
}
