import { nonDefaultZone } from '@/lib/trading-day';
import type { PipelineRange } from '@/types/pipeline';

/**
 * Query keys of the pipeline service (no 'use client'). The key holds every request parameter, so
 * a new date range is a new cache entry: rows of two ranges are never merged.
 */
export const pipelineQueryKeys = {
	all: ['pipeline'] as const,
	/** Zone 1 keeps the key `['pipeline', 'live-status']`; another zone is its own cache entry. */
	liveStatus: (zone?: string | null) => {
		const active = nonDefaultZone(zone);
		return active === undefined
			? ([...pipelineQueryKeys.all, 'live-status'] as const)
			: ([...pipelineQueryKeys.all, 'live-status', active] as const);
	},
	/** The zone is part of the key only when it is not the default Zone 1 (the Zone 1 key is unchanged). */
	range: ({ from, to, limit, zone }: PipelineRange) => {
		const active = nonDefaultZone(zone);
		return [
			...pipelineQueryKeys.all,
			'all',
			active === undefined ? { from, to, limit } : { from, to, limit, zone: active },
		] as const;
	},
};
