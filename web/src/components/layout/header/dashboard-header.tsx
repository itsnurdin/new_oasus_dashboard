'use client';

import { AccountMenu } from '@/components/layout/header/account-menu';
import { HeaderBreadcrumb } from '@/components/layout/header/breadcrumb';
import { LiveClock } from '@/components/layout/header/live-clock';
import { SidebarToggle } from '@/components/layout/header/sidebar-toggle';
import { ThemeCycle } from '@/components/layout/theme-cycle';
import { Separator } from '@/components/ui/separator';

const DIVIDER = 'data-vertical:h-4 data-vertical:self-center';

/** ciora sticky topbar: `min-h-16`, hairline bottom border, `bg-card/95 backdrop-blur-md`. */
export function DashboardHeader({ showAccount }: { showAccount: boolean }) {
	return (
		<header className="sticky top-0 z-20 flex min-h-16 shrink-0 items-center gap-3 border-b border-border/60 bg-card/95 px-4 backdrop-blur-md sm:px-5">
			<SidebarToggle />
			<Separator orientation="vertical" className={DIVIDER} />
			<div className="min-w-0 flex-1">
				<HeaderBreadcrumb />
			</div>
			<div className="hidden items-center gap-3 sm:flex">
				<LiveClock />
				<Separator orientation="vertical" className={DIVIDER} />
			</div>
			<ThemeCycle />
			{showAccount ? <AccountMenu /> : null}
		</header>
	);
}
