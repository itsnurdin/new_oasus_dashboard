'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment } from 'react';
import { activeNavItem, type NavItem } from '@/components/layout/nav-config';
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { routes } from '@/routes';

/** Path segments below the matched nav item, e.g. /single-story/fxeth -> ["fxeth"]. */
function trailingSegments(item: NavItem, pathname: string): string[] {
	const base = pathname.startsWith(item.url) ? item.url : (item.matchPrefix ?? item.url);
	return pathname.slice(base.length).split('/').filter(Boolean).map(decodeURIComponent);
}

/** "Dashboard / <page> [/ <segment>]" derived from the nav config (no per-page wiring). */
export function HeaderBreadcrumb() {
	const pathname = usePathname();
	const item = activeNavItem(pathname);
	const segments = item ? trailingSegments(item, pathname) : [];

	return (
		<Breadcrumb>
			<BreadcrumbList className="text-xs">
				<BreadcrumbItem className="hidden sm:inline-flex">
					<BreadcrumbLink render={<Link href={routes.web.home} />}>
						Dashboard
					</BreadcrumbLink>
				</BreadcrumbItem>
				{item ? (
					<>
						<BreadcrumbSeparator className="hidden sm:block" />
						<BreadcrumbItem>
							{segments.length > 0 ? (
								<BreadcrumbLink render={<Link href={item.url} />}>
									{item.title}
								</BreadcrumbLink>
							) : (
								<BreadcrumbPage>{item.title}</BreadcrumbPage>
							)}
						</BreadcrumbItem>
						{segments.map((segment, index) => (
							<Fragment key={segment}>
								<BreadcrumbSeparator />
								<BreadcrumbItem>
									{index === segments.length - 1 ? (
										<BreadcrumbPage className="font-mono">
											{segment}
										</BreadcrumbPage>
									) : (
										<span className="font-mono">{segment}</span>
									)}
								</BreadcrumbItem>
							</Fragment>
						))}
					</>
				) : null}
			</BreadcrumbList>
		</Breadcrumb>
	);
}
