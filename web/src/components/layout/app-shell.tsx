'use client';

import type { ReactNode } from 'react';
import { DeskHydrator } from '@/components/layout/desk/desk-hydrator';
import { DeskPanel } from '@/components/layout/desk/desk-panel';
import type { NavFeatures } from '@/components/layout/nav-config';
import { TopBar } from '@/components/layout/top-bar';
import { ViewSettingsHydrator } from '@/components/layout/view-settings-hydrator';
import { cn } from '@/lib/utils';
import { useDeskStore } from '@/stores/desk';

/**
 * Shell: one sticky top bar over a main column and the TelemetryDesk aside. The page scrolls (no
 * inner scroller). Wide screens put the desk to the right; narrow screens stack it below the
 * content. When the desk is hidden the main column fills the width.
 */
export function AppShell({
	features,
	appName,
	showAccount,
	children,
}: {
	features: NavFeatures;
	appName: string;
	showAccount: boolean;
	children: ReactNode;
}) {
	const deskOpen = useDeskStore((state) => state.open);
	return (
		<div className="flex min-h-svh flex-col bg-background">
			<DeskHydrator />
			<ViewSettingsHydrator />
			<TopBar features={features} appName={appName} showAccount={showAccount} />
			<div
				className={cn(
					'mx-auto grid w-full max-w-[1800px] flex-1 grid-cols-1 items-start gap-4 p-0',
					deskOpen && 'xl:grid-cols-[minmax(0,1fr)_20rem] xl:pr-6',
				)}
			>
				<main id="main" className="flex min-w-0 flex-col">
					{children}
				</main>
				{deskOpen ? (
					<div className="px-4 pb-6 xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)] xl:overflow-y-auto xl:px-0 xl:pb-0 xl:pt-6">
						<DeskPanel />
					</div>
				) : null}
			</div>
		</div>
	);
}
