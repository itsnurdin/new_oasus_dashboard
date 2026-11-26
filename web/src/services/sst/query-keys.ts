import type { SstDayParams } from './types';

/** Query keys of the sst service (no 'use client', so server code and tests can import them). */
export interface SstListParams {
	readonly day?: string;
	readonly zone?: string;
	readonly pair?: string;
}

export const sstQueryKeys = {
	all: ['sst'] as const,
	dates: () => [...sstQueryKeys.all, 'dates'] as const,
	zones: () => [...sstQueryKeys.all, 'zones'] as const,
	grouped: (params: SstDayParams) => [...sstQueryKeys.all, 'grouped', params] as const,
	list: (params: SstListParams) => [...sstQueryKeys.all, 'list', params] as const,
	winners: (params: SstDayParams) => [...sstQueryKeys.all, 'winners', params] as const,
};
