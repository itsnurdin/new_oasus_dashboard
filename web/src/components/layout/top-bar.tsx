'use client';

import { EllipsisIcon, PanelRightIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ActiveZoneSelect } from '@/components/layout/active-zone-select';
import { AccountMenu } from '@/components/layout/header/account-menu';
import {
	activeNavItem,
	isNavItemActive,
	moreNav,
	type NavFeatures,
	primaryNav,
	visibleNav,
} from '@/components/layout/nav-config';
import { ThemeCycle } from '@/components/layout/theme-cycle';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { withRange } from '@/lib/nuqs/range-params';
import { withZone } from '@/lib/nuqs/zone-params';
import { cn } from '@/lib/utils';
import { routes } from '@/routes';
import { useDeskStore } from '@/stores/desk';

const LINK =
	'inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/** Publishes the bar height (it wraps on narrow screens) for sticky elements that sit below it. */
function usePublishHeaderHeight() {
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		const element = ref.current;
		if (!element) return;
		const publish = () =>
			document.documentElement.style.setProperty(
				'--app-header-h',
				`${element.offsetHeight}px`,
			);
		publish();
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
		observer?.observe(element);
		return () => observer?.disconnect();
	}, []);
	return ref;
}

/**
 * The one sticky top bar: brand, a semantic nav of the five pages (links with aria-current, not
 * tabs), the global zone dropdown (zone pages only, right before the More menu), a More menu for the routes outside the
 * primary nav, theme cycle, the TelemetryDesk toggle
 * and, when the password gate is on, the account menu. No sidebar, no dock, no live badge.
 */
export function TopBar({
	features,
	appName,
	showAccount,
}: {
	features: NavFeatures;
	appName: string;
	showAccount: boolean;
}) {
	const pathname = usePathname();
	const search = useSearchParams();
	const hrefOf = (item: { url: string; range?: boolean; zone?: boolean }) => {
		const ranged = item.range ? withRange(item.url, search) : item.url;
		return item.zone ? withZone(ranged, search) : ranged;
	};
	const active = activeNavItem(pathname);
	const more = visibleNav(moreNav, features);
	const deskOpen = useDeskStore((state) => state.open);
	const toggleDesk = useDeskStore((state) => state.toggle);
	const headerRef = usePublishHeaderHeight();

	return (
		<header
			ref={headerRef}
			className="sticky top-0 z-30 flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border/60 bg-card/95 px-4 py-1 backdrop-blur-md sm:px-6"
		>
			<Link
				href={routes.web.home}
				aria-label={`${appName} home`}
				className="rounded-lg text-sm font-extrabold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				{appName}
			</Link>
			<nav
				aria-label="Primary"
				className="-mx-1.5 -my-1.5 min-w-0 flex-1 overflow-x-auto px-1.5 py-1.5"
			>
				<ul className="m-0 flex list-none items-center gap-1 p-0">
					{primaryNav.map((item) => {
						const isActive = item === active;
						return (
							<li key={item.url}>
								<Link
									href={hrefOf(item)}
									aria-current={isActive ? 'page' : undefined}
									className={cn(
										LINK,
										isActive
											? 'bg-primary/15 text-foreground'
											: 'text-muted-foreground hover:bg-muted hover:text-foreground',
									)}
								>
									{item.title}
								</Link>
							</li>
						);
					})}
				</ul>
			</nav>
			<div className="flex items-center gap-1">
				<ActiveZoneSelect />
				<DropdownMenu>
					<DropdownMenuTrigger
						aria-label="More pages"
						render={
							<Button variant="ghost" size="icon" className="text-muted-foreground" />
						}
					>
						<EllipsisIcon aria-hidden />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" sideOffset={8} className="w-44">
						{more.map((item) => (
							<DropdownMenuItem
								key={item.url}
								render={<Link href={hrefOf(item)} />}
								aria-current={isNavItemActive(item, pathname) ? 'page' : undefined}
							>
								{item.title}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
				<ThemeCycle />
				<Button
					variant="ghost"
					size="icon"
					aria-pressed={deskOpen}
					aria-label="TelemetryDesk"
					title={deskOpen ? 'Hide TelemetryDesk' : 'Show TelemetryDesk'}
					onClick={toggleDesk}
					className={cn('text-muted-foreground', deskOpen && 'bg-muted text-foreground')}
				>
					<PanelRightIcon aria-hidden />
				</Button>
				{showAccount ? <AccountMenu /> : null}
			</div>
		</header>
	);
}
