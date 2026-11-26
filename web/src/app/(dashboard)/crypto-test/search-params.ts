import { parseAsStringLiteral } from 'nuqs';
import { parseAsChartId } from '@/lib/nuqs/parsers';
import { QUOTE_TIMEZONES } from '@/services/crypto-test/types';

/** URL state of /crypto-test: `?tz=newyork|mexico|rio&chart=pbtc` (pbtc = the current default tab). */
export const cryptoTestSearchParams = {
	tz: parseAsStringLiteral(QUOTE_TIMEZONES).withDefault('newyork'),
	chart: parseAsChartId.withDefault('pbtc'),
};

export const cryptoTestUrlOptions = { history: 'replace', shallow: true } as const;
