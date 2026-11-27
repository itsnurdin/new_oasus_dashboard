import 'server-only';
import type { QueryClient } from '@tanstack/react-query';
import { LIVE_STALE_TIME } from '@/config/cache';
import { axiosServer } from '@/lib/axios/server';
import type { QuoteTimezone } from '@/routes';
import { cryptoTestQueryKeys } from './query-keys';
import { requestCryptoTest } from './requests';

/** Server prefetch of /crypto-test. A failure is swallowed: the client refetches and shows its error state. */
export async function prefetchCryptoTest(
	queryClient: QueryClient,
	tz: QuoteTimezone,
): Promise<void> {
	await queryClient.prefetchQuery({
		queryKey: cryptoTestQueryKeys.byTimezone(tz),
		queryFn: () => requestCryptoTest(axiosServer, tz),
		staleTime: LIVE_STALE_TIME,
	});
}
