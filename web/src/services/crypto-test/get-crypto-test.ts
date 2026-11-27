import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import { axiosClient } from '@/lib/axios/client';
import type { QuoteTimezone } from '@/routes';
import type { CryptoTest } from '@/types/crypto-test';
import { cryptoTestQueryKeys } from './query-keys';
import { requestCryptoTest } from './requests';

/** Crypto Test rows of one timezone variant; polls every 30 s while the route is mounted. */
export function getCryptoTest(tz: QuoteTimezone): Promise<CryptoTest> {
	return requestCryptoTest(axiosClient, tz);
}

const cryptoTestQueryOptions = (tz: QuoteTimezone) =>
	queryOptions({
		queryKey: cryptoTestQueryKeys.byTimezone(tz),
		queryFn: () => getCryptoTest(tz),
		staleTime: LIVE_STALE_TIME,
		refetchInterval: LIVE_REFETCH_MS,
		refetchIntervalInBackground: false,
	});

export function useGetCryptoTest(tz: QuoteTimezone) {
	return useQuery(cryptoTestQueryOptions(tz));
}
