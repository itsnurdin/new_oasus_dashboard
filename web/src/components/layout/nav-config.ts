import {
	ActivityIcon,
	BookOpenTextIcon,
	FlaskConicalIcon,
	LayersIcon,
	type LucideIcon,
	TrophyIcon,
	WorkflowIcon,
} from 'lucide-react';
import { routes } from '@/routes';

/**
 * Data-driven navigation (reference nav-config pattern). Feature routes plug in here; an item with
 * `feature` is shown only when that behaviour flag is on (the server layout passes the flags,
 * because config/behaviour.ts reads server env).
 */
export type NavFeature = 'winners';

export interface NavItem {
	title: string;
	url: string;
	icon: LucideIcon;
	feature?: NavFeature;
	/** Path prefixes that also mark this item active (e.g. /single-story/peth). */
	matchPrefix?: string;
}

export interface NavGroup {
	label: string;
	items: NavItem[];
}

export type NavFeatures = Readonly<Record<NavFeature, boolean>>;

export const navGroups: NavGroup[] = [
	{
		label: 'Story',
		items: [
			{ title: 'Set Story', url: routes.web.setStory.index, icon: LayersIcon },
			{
				title: 'Winners',
				url: routes.web.setStory.winners,
				icon: TrophyIcon,
				feature: 'winners',
			},
			{
				title: 'Single Story',
				url: routes.web.singleStory.chart('peth'),
				icon: BookOpenTextIcon,
				matchPrefix: routes.web.singleStory.index,
			},
		],
	},
	{
		label: 'Market',
		items: [
			{ title: 'Crypto Test', url: routes.web.cryptoTest, icon: FlaskConicalIcon },
			{ title: 'Pipeline', url: routes.web.pipeline, icon: WorkflowIcon },
		],
	},
	{
		label: 'System',
		items: [{ title: 'Status', url: routes.web.status, icon: ActivityIcon }],
	},
];

/** Groups with flagged-off items removed; empty groups dropped. */
export function visibleNavGroups(groups: readonly NavGroup[], features: NavFeatures): NavGroup[] {
	return groups
		.map((group) => ({
			...group,
			items: group.items.filter((item) => !item.feature || features[item.feature]),
		}))
		.filter((group) => group.items.length > 0);
}

/** Active when the path equals the item url, or starts with its url / matchPrefix segment. */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
	const prefixes = [item.url, item.matchPrefix].filter((value): value is string =>
		Boolean(value),
	);
	return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Deepest matching nav item (one active item even when urls nest, e.g. /set-story/winners). */
export function activeNavItem(
	pathname: string,
	groups: readonly NavGroup[] = navGroups,
): NavItem | undefined {
	return groups
		.flatMap((group) => group.items)
		.filter((item) => isNavItemActive(item, pathname))
		.sort((a, b) => b.url.length - a.url.length)[0];
}
