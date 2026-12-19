import { createLoader, parseAsString } from 'nuqs/server';
import { nonDefaultZone } from '@/lib/trading-day';

/**
 * The shared zone of the dashboard: `?zone=Zone 2`, one verbatim string (no trim, no case folding) read by every zone page.
 * Absent = Zone 1, the default (not the first listed zone). Choosing the default REMOVES the param, so Zone 1 URLs stay as
 * they were. Spread this map into a route's own search-params map.
 */
export const zoneSearchParams = {
	zone: parseAsString,
};

export const zoneUrlOptions = { history: 'replace', shallow: true } as const;

export const loadZoneSearchParams = createLoader(zoneSearchParams);

/**
 * `href` carrying the zone of the current URL, like `withRange` carries the range. Only a non-default zone is carried
 * (verbatim, also an unknown one); the default or an empty zone leaves `href` unchanged. A `zone` already on `href` is
 * replaced.
 */
export function withZone(
	href: string,
	search: { get(name: string): string | null } | null,
): string {
	const zone = nonDefaultZone(search?.get('zone') ?? null);
	if (zone === undefined) return href;
	const [path, query = ''] = href.split('?');
	const params = new URLSearchParams(query);
	params.set('zone', zone);
	return `${path}?${params.toString()}`;
}
