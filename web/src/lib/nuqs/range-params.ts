import { createLoader } from 'nuqs/server';
import { parseAsTradingDay } from '@/lib/nuqs/parsers';
import { isTradingDay } from '@/lib/trading-day';

/**
 * The shared trading-day range of the page head: `?start=2026-09-07&end=2026-09-08` (inclusive
 * trading days). `day` is the legacy single-day alias of /set-story; it is only read, and cleared
 * as soon as a range is written. Spread this map into a route's own search-params map.
 */
export const rangeSearchParams = {
	start: parseAsTradingDay,
	end: parseAsTradingDay,
	day: parseAsTradingDay,
};

export const rangeUrlOptions = { history: 'replace', shallow: true } as const;

export const loadRangeSearchParams = createLoader(rangeSearchParams);

export interface RangeUrlState {
	readonly start: string | null;
	readonly end: string | null;
	readonly day: string | null;
}

/** Explicit range from the URL (start/end/day), or null when the URL holds none. Swaps an inverted pair. */
export function explicitRangeOf(url: RangeUrlState): { start: string; end: string } | null {
	const start = url.start ?? url.day ?? url.end;
	const end = url.end ?? url.day ?? url.start;
	if (!start || !end) return null;
	return start <= end ? { start, end } : { start: end, end: start };
}

/**
 * `href` carrying the trading-day range of the current URL (`?start&end`; the legacy `day` alias
 * counts as one day). Navigation between the pages that share the range (Set Story, Single Story,
 * TSP Log, Chart) uses it, so a range set on one page applies on the next. Returns `href`
 * unchanged when the URL holds no valid range.
 */
export function withRange(
	href: string,
	search: { get(name: string): string | null } | null,
): string {
	const valid = (name: string) => {
		const value = search?.get(name) ?? null;
		return value !== null && isTradingDay(value) ? value : null;
	};
	const range = explicitRangeOf({ start: valid('start'), end: valid('end'), day: valid('day') });
	if (!range) return href;
	const [path, query = ''] = href.split('?');
	const params = new URLSearchParams(query);
	params.set('start', range.start);
	params.set('end', range.end);
	return `${path}?${params.toString()}`;
}
