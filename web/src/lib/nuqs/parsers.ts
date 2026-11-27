import { createParser, parseAsInteger, parseAsString } from 'nuqs/server';
import { type ChartId, isChartId } from '@/config/charts';
import { isTradingDay, type TradingDay } from '@/lib/trading-day';

/**
 * Typed URL-state parsers shared by every route's `search-params.ts`. An invalid value parses to
 * null, so the route falls back to its default instead of crashing on a hand-edited URL.
 */
export const parseAsTradingDay = createParser<TradingDay>({
	parse: (value) => (isTradingDay(value) ? value : null),
	serialize: (value) => value,
});

export const parseAsChartId = createParser<ChartId>({
	parse: (value) => (isChartId(value) ? value : null),
	serialize: (value) => value,
});

/** `chart=all` or one chart id. */
export const parseAsChartFilter = createParser<ChartId | 'all'>({
	parse: (value) => (value === 'all' || isChartId(value) ? value : null),
	serialize: (value) => value,
});

/** Zone names are stored verbatim (e.g. "Zone 1"); an empty zone is never selectable (D10). */
export const parseAsZone = parseAsString;

export const parseAsSearch = parseAsString.withDefault('');

/** A page-size parameter restricted to an allow-list (e.g. 10/20/50/100). */
export function parseAsLimit(allowed: readonly number[], fallback: number) {
	return createParser<number>({
		parse: (value) => {
			const parsed = parseAsInteger.parse(value);
			return parsed !== null && allowed.includes(parsed) ? parsed : null;
		},
		serialize: (value) => String(value),
	}).withDefault(fallback);
}
