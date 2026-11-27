import { createLoader, parseAsStringLiteral } from 'nuqs/server';
import { parseAsChartId } from '@/lib/nuqs/parsers';
import { QUOTE_TIMEZONES } from '@/types/crypto-test';

/** URL state of /crypto-test: `?tz=newyork|mexico|rio&chart=pbtc` (pbtc = the current default tab). */
export const cryptoTestSearchParams = {
	tz: parseAsStringLiteral(QUOTE_TIMEZONES).withDefault('newyork'),
	chart: parseAsChartId.withDefault('pbtc'),
};

export const cryptoTestUrlOptions = { history: 'replace', shallow: true } as const;

export const loadCryptoTestSearchParams = createLoader(cryptoTestSearchParams);
