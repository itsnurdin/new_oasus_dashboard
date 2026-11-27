import type { Metadata } from 'next';
import { EmptyState } from '@/components/empty-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { requireSession } from '@/lib/auth/require-session';

export const metadata: Metadata = { title: 'Chart' };

/** Placeholder until the Chart phase: the page head and an empty state, nothing faked. */
export default async function ChartPage() {
	await requireSession();
	return (
		<PageShell>
			<PageHead title="Chart" info="Price chart with the story markers. Times are ET." />
			<EmptyState
				kind="empty"
				framed
				title="Chart is not built yet"
				description="This page arrives in a later phase. Set Story, Single Story and TSP Log are available."
			/>
		</PageShell>
	);
}
