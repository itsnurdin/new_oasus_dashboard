import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { LIVE_STALE_TIME } from '@/config/cache';
import { axiosServer } from '@/lib/axios/server';
import { systemQueryKeys } from './query-keys';
import { requestUpstreamStatus } from './requests';

/** Server prefetch of /status. A failure is swallowed: the client probes again and shows its error state. */
export async function prefetchUpstreamStatus(queryClient: QueryClient): Promise<void> {
	await queryClient.prefetchQuery({
		queryKey: systemQueryKeys.upstream(),
		queryFn: () => requestUpstreamStatus(axiosServer),
		staleTime: LIVE_STALE_TIME,
		retry: false,
	});
}
