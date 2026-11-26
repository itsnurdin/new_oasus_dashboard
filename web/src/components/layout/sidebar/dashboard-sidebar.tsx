'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
	activeNavItem,
	type NavFeatures,
	navGroups,
	visibleNavGroups,
} from '@/components/layout/nav-config';
import { SidebarLogo } from '@/components/layout/sidebar/sidebar-logo';
import {
	Sidebar,
	SidebarContent,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

/**
 * 248px sidebar (ciora): 10px section labels, 13px items with a 28px tinted icon tile, active item
 * on the sidebar-accent surface. Collapses to an icon rail on desktop and to a sheet on phones.
 */
export function DashboardSidebar({
	features,
	appName,
}: {
	features: NavFeatures;
	appName: string;
}) {
	const pathname = usePathname();
	const { state, isMobile, setOpenMobile } = useSidebar();
	const isRail = !isMobile && state === 'collapsed';
	const groups = visibleNavGroups(navGroups, features);
	const active = activeNavItem(pathname, groups);

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader className={cn(isRail && 'justify-center px-2')}>
				<SidebarLogo appName={appName} showWordmark={!isRail} />
			</SidebarHeader>
			<SidebarContent>
				<nav aria-label="Primary">
					{groups.map((group) => (
						<SidebarGroup key={group.label}>
							<SidebarGroupLabel className="uppercase">
								{group.label}
							</SidebarGroupLabel>
							<SidebarGroupContent>
								<SidebarMenu>
									{group.items.map((item) => {
										const isActive = item === active;
										const Icon = item.icon;
										return (
											<SidebarMenuItem key={item.url}>
												<SidebarMenuButton
													isActive={isActive}
													tooltip={item.title}
													render={
														<Link
															href={item.url}
															aria-current={
																isActive ? 'page' : undefined
															}
															onClick={() => setOpenMobile(false)}
														/>
													}
												>
													<span
														aria-hidden
														className={cn(
															'flex size-7 shrink-0 items-center justify-center rounded-lg group-data-[collapsible=icon]:size-4 group-data-[collapsible=icon]:bg-transparent',
															isActive ? 'bg-primary/15' : 'bg-muted',
														)}
													>
														<Icon />
													</span>
													<span>{item.title}</span>
												</SidebarMenuButton>
											</SidebarMenuItem>
										);
									})}
								</SidebarMenu>
							</SidebarGroupContent>
						</SidebarGroup>
					))}
				</nav>
			</SidebarContent>
		</Sidebar>
	);
}
