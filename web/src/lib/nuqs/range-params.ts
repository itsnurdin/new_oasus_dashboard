import { createLoader } from 'nuqs/server';
import { parseAsTradingDay } from '@/lib/nuqs/parsers';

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
