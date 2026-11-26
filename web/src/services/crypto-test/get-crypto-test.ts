import { queryOptions, useQuery } from '@tanstack/react-query';
import { LIVE_REFETCH_MS, LIVE_STALE_TIME } from '@/config/cache';
import { parseWire } from '@/lib/api/parse';
import { axiosClient } from '@/lib/axios/client';
import { type QuoteTimezone, routes } from '@/routes';
import { toCryptoTest } from './mappers';
import { cryptoTestQueryKeys } from './query-keys';
import { cryptoTestWireSchema } from './schema';
import type { CryptoTest } from './types';

/** Crypto Test rows of one timezone variant; polls every 30 s while the route is mounted. */
export async function getCryptoTest(tz: QuoteTimezone): Promise<CryptoTest> {
	const response = await axiosClient.get<unknown>(routes.api.cryptoTest(tz));
	return toCryptoTest(parseWire(cryptoTestWireSchema, response.data, 'crypto test'));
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
