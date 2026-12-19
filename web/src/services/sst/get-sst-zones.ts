import { queryOptions, useQuery } from '@tanstack/react-query';
import { SST_LOOKUP_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { ZoneOption } from '@/types/sst';
import { sstQueryKeys } from './query-keys';
import { requestSstZones } from './requests';

/** Selectable zones with their row counts (`GET /sst/zones`, empty zone removed). */
export function getSstZones(): Promise<ZoneOption[]> {
	return requestSstZones(axiosClient);
}

const sstZonesQueryOptions = () =>
	queryOptions({
		queryKey: sstQueryKeys.zones(),
		queryFn: getSstZones,
		staleTime: SST_LOOKUP_STALE_TIME,
	});

/** `enabled=false` on a page without the zone control (the lookup is then never requested). */
export function useSstZones({ enabled = true }: { enabled?: boolean } = {}) {
	return useQuery({ ...sstZonesQueryOptions(), enabled });
}
