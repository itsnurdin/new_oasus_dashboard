import { nonDefaultZone } from '@/lib/trading-day';
import type { SstDayParams, SstListParams } from '@/types/sst';

/** Query keys of the sst service (no 'use client', so server code and tests can import them). */
export const sstQueryKeys = {
	all: ['sst'] as const,
	/** The zone is part of the key only when it is not the default Zone 1 (the Zone 1 key stays `['sst', 'dates']`). */
	dates: (zone?: string | null) => {
		const active = nonDefaultZone(zone);
		return active === undefined
			? ([...sstQueryKeys.all, 'dates'] as const)
			: ([...sstQueryKeys.all, 'dates', active] as const);
	},
	/** Zone 1 keeps the key `['sst', 'live-status']`; another zone is its own cache entry. */
	liveStatus: (zone?: string | null) => {
		const active = nonDefaultZone(zone);
		return active === undefined
			? ([...sstQueryKeys.all, 'live-status'] as const)
			: ([...sstQueryKeys.all, 'live-status', active] as const);
	},
	zones: () => [...sstQueryKeys.all, 'zones'] as const,
	grouped: (params: SstDayParams) => [...sstQueryKeys.all, 'grouped', params] as const,
	list: (params: SstListParams) => [...sstQueryKeys.all, 'list', params] as const,
	winners: (params: SstDayParams) => [...sstQueryKeys.all, 'winners', params] as const,
};
