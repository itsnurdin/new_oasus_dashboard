import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_STALE_TIME } from '@/config/cache';
import { parseWire } from '@/lib/api/parse';
import { axiosClient } from '@/lib/axios/client';
import { routes } from '@/routes';
import { type SstZones, sstZonesSchema } from '@/schemas/sst';
import { systemQueryKeys } from './query-keys';

/**
 * Reference service pattern: fetcher -> queryOptions -> hook. Components never call axios.
 * Upstream readiness is probed with the cheapest real read (`/sst/zones`), through the BFF.
 */
export interface UpstreamStatus {
	reachable: true;
	latencyMs: number;
	zones: SstZones['zones'];
}

export async function getUpstreamStatus(): Promise<UpstreamStatus> {
	const started = performance.now();
	const response = await axiosClient.get<unknown>(routes.api.sst.zones);
	const body = parseWire(sstZonesSchema, response.data, 'sst zones');
	return {
		reachable: true,
		latencyMs: Math.round(performance.now() - started),
		zones: body.zones,
	};
}

const upstreamStatusQueryOptions = () =>
	queryOptions({
		queryKey: systemQueryKeys.upstream(),
		queryFn: getUpstreamStatus,
		staleTime: LIVE_STALE_TIME,
		retry: false,
		meta: { skipGlobalErrorToast: true },
	});

export function useUpstreamStatus() {
	return useQuery(upstreamStatusQueryOptions());
}
