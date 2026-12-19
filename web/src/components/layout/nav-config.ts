import { routes } from '@/routes';

/**
 * Data-driven navigation. `primaryNav` is the five-page top bar (a semantic nav, not tabs).
 * `moreNav` holds the routes that stay reachable but are not primary pages (Winners, Crypto Test,
 * Status); the top bar shows them in a "More" menu. An item with `feature` is shown only when that
 * behaviour flag is on (the server layout passes the flags, because config/behaviour.ts reads
 * server env).
 */
export type NavFeature = 'winners';

export interface NavItem {
	title: string;
	url: string;
	feature?: NavFeature;
	/** Path prefixes that also mark this item active (e.g. /single-story/peth). */
	matchPrefix?: string;
	/** The page shares the trading-day range (`?start&end`): the link carries the current range. */
	range?: boolean;
	/** The page shares the zone (`?zone`): the link carries the current zone. */
	zone?: boolean;
}

export type NavFeatures = Readonly<Record<NavFeature, boolean>>;

export const primaryNav: readonly NavItem[] = [
	{ title: 'Set Story', url: routes.web.setStory.index, range: true, zone: true },
	{
		title: 'Single Story',
		url: routes.web.singleStory.chart('peth'),
		matchPrefix: routes.web.singleStory.index,
		range: true,
		zone: true,
	},
	{ title: 'TSP Log', url: routes.web.tspLog, range: true, zone: true },
	{ title: 'Chart', url: routes.web.chart, range: true, zone: true },
	{ title: 'Setting', url: routes.web.setting },
];

export const moreNav: readonly NavItem[] = [
	{ title: 'Winners', url: routes.web.setStory.winners, feature: 'winners', zone: true },
	{ title: 'Crypto Test', url: routes.web.cryptoTest },
	{ title: 'Status', url: routes.web.status },
];

/** Items with a flagged-off feature removed. */
export function visibleNav(items: readonly NavItem[], features: NavFeatures): NavItem[] {
	return items.filter((item) => !item.feature || features[item.feature]);
}

/** Active when the path equals the item url, or starts with its url / matchPrefix segment. */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
	const prefixes = [item.url, item.matchPrefix].filter((value): value is string =>
		Boolean(value),
	);
	return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Deepest matching primary item (one active item even when urls nest). */
export function activeNavItem(
	pathname: string,
	items: readonly NavItem[] = primaryNav,
): NavItem | undefined {
	return items
		.filter((item) => isNavItemActive(item, pathname))
		.sort((a, b) => b.url.length - a.url.length)[0];
}

/** The global zone control: a dropdown on the zone pages, not rendered elsewhere (Setting, Crypto Test, Status, ...). */
export type ZoneScope = 'select' | 'hidden';

const ZONE_PATHS: readonly string[] = [
	routes.web.setStory.index,
	routes.web.singleStory.index,
	routes.web.tspLog,
	routes.web.chart,
	// the legacy path redirects to the TSP Log and carries the zone
	routes.web.pipeline,
];

/** `select` on /set-story (+ /winners), /single-story/*, /tsp-log, /chart and /pipeline; `hidden` on every other path. */
export function zoneScopeOf(pathname: string): ZoneScope {
	return ZONE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
		? 'select'
		: 'hidden';
}
