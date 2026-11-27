import { cookies } from 'next/headers';
import { DashboardHeader } from '@/components/layout/header/dashboard-header';
import { DashboardSidebar } from '@/components/layout/sidebar/dashboard-sidebar';
import { SIDEBAR_COOKIE_NAME, SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { behaviour } from '@/config/behaviour';
import { env } from '@/config/env';
import { gateConfig } from '@/lib/auth/gate';
import { requireSession } from '@/lib/auth/require-session';

/**
 * Dashboard shell: SidebarProvider + 248px sidebar + sticky topbar. The auth redirect happens in
 * src/proxy.ts; requireSession() repeats the check here (defense in depth). Feature flags are resolved here (server env) and passed down.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
	await requireSession();
	const cookieStore = await cookies();
	const isSidebarOpen = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== 'false';
	const features = { winners: behaviour.winners } as const;

	return (
		<SidebarProvider defaultOpen={isSidebarOpen} className="h-svh overflow-hidden">
			<DashboardSidebar features={features} appName={env.NEXT_PUBLIC_APP_NAME} />
			<SidebarInset className="min-w-0 overflow-y-auto bg-background">
				<DashboardHeader showAccount={gateConfig().enabled} />
				<div className="flex min-h-0 flex-1 flex-col">{children}</div>
			</SidebarInset>
		</SidebarProvider>
	);
}
