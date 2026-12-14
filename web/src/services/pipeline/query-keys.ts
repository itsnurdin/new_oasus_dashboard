import type { PipelineRange } from '@/types/pipeline';

/**
 * Query keys of the pipeline service (no 'use client'). The key holds every request parameter, so
 * a new date range is a new cache entry: rows of two ranges are never merged.
 */
export const pipelineQueryKeys = {
	all: ['pipeline'] as const,
	liveStatus: () => [...pipelineQueryKeys.all, 'live-status'] as const,
	range: ({ from, to, limit }: PipelineRange) =>
		[...pipelineQueryKeys.all, 'all', { from, to, limit }] as const,
};
