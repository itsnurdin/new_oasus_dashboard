import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { behaviour } from '@/config/behaviour';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchSstWinners } from '@/services/sst/prefetch.server';
import { SetStorySkeleton } from '../_components/states';
import { loadSetStorySearchParams } from '../search-params';
import { WinnersClient } from './client';

export const metadata: Metadata = {
	title: 'Set Story winners (legacy)',
	description:
		'Legacy winners view of the sst table, kept behind a flag until "winner" is redefined (D8).',
};

/** Legacy winners view (D8). Off unless `behaviour.winners`: the route 404s and nothing is prefetched. */
export default async function WinnersPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	await requireSession();
	if (!behaviour.winners) notFound();
	const urlState = await loadSetStorySearchParams(searchParams);
	const queryClient = getQueryClient();
	await prefetchSstWinners(queryClient, { day: urlState.day, zone: urlState.zone });

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<Suspense fallback={<SetStorySkeleton />}>
				<WinnersClient />
			</Suspense>
		</HydrationBoundary>
	);
}
