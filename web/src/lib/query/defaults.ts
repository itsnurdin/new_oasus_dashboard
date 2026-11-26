import { type DefaultOptions, defaultShouldDehydrateQuery } from '@tanstack/react-query';
import { QUERY_GC_TIME, QUERY_STALE_TIME } from '@/config/cache';
import { toProblemError } from '@/lib/api/problem';

const MAX_RETRIES = 3;

export const queryDefaults: DefaultOptions = {
	queries: {
		staleTime: QUERY_STALE_TIME,
		gcTime: QUERY_GC_TIME,
		refetchOnWindowFocus: true,
		refetchOnReconnect: true,
		// No retry on 4xx: a bad day/zone parameter will not fix itself.
		retry: (failureCount, error) => {
			const { status } = toProblemError(error);
			return !(status >= 400 && status < 500) && failureCount < MAX_RETRIES;
		},
	},
	dehydrate: {
		shouldDehydrateQuery: (query) =>
			defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
	},
};
