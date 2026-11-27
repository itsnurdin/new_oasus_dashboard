import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { PageHeader, PageShell } from '@/components/page-header';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchUpstreamStatus } from '@/services/system/prefetch.server';
import { StatusClient } from './client';

export const metadata: Metadata = { title: 'Status' };

/** Server entry: probes the upstream once on the server and hands the cache to the client (no URL state). */
export default async function StatusPage() {
	await requireSession();
	const queryClient = getQueryClient();
	await prefetchUpstreamStatus(queryClient);

	return (
		<PageShell>
			<PageHeader
				title="Status"
				description="Web container and data service reachability (read-only probe through the BFF)."
			/>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<StatusClient />
			</HydrationBoundary>
		</PageShell>
	);
}
