'use client';

import { useQueries } from '@tanstack/react-query';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import type { PipelineChunkPart } from '@/types/pipeline';
import { pipelineAllQueryOptions } from './get-pipeline-all';

/**
 * The pipeline rows of fixed calendar chunks (`lib/pipeline-chunks.ts`), one cached query per chunk under the same key
 * as any other page that asks for that date range. Used to find the MC start of a record (D44); a failing chunk shows
 * its own notice there, so the global error toast is skipped.
 */
export function useGetPipelineChunks(
	chunks: readonly { from: string; to: string }[],
	enabled: boolean,
): readonly PipelineChunkPart[] {
	return useQueries({
		queries: chunks.map((chunk) => ({
			...pipelineAllQueryOptions(
				{ from: chunk.from, to: chunk.to, limit: PIPELINE_MAX_LIMIT },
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
