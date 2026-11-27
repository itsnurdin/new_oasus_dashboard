import { AppShell } from '@/components/layout/app-shell';
import { behaviour } from '@/config/behaviour';
import { env } from '@/config/env';
import { gateConfig } from '@/lib/auth/gate';
import { requireSession } from '@/lib/auth/require-session';

/**
 * Dashboard shell: one sticky top bar, the page, and the TelemetryDesk aside. The auth redirect
 * happens in src/proxy.ts; requireSession() repeats the check here (defense in depth). Feature
 * flags are resolved here (server env) and passed down.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
	await requireSession();
	const features = { winners: behaviour.winners } as const;

	return (
		<AppShell
			features={features}
			appName={env.NEXT_PUBLIC_APP_NAME}
			showAccount={gateConfig().enabled}
		>
			{children}
		</AppShell>
	);
}
