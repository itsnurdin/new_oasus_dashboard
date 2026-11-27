import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchSetStory } from '@/services/sst/prefetch.server';
import { SetStorySkeleton } from './_components/states';
import { SetStoryClient } from './client';
import { loadSetStorySearchParams } from './search-params';

export const metadata: Metadata = {
	title: 'Crypto Set Story',
	description:
		'Set Story of the six charts per trading day (UTC 17:00 to 17:00), every record shown.',
};

/** Server entry: reads the URL state, prefetches the day, hands the cache to the client. */
export default async function SetStoryPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	await requireSession();
	const urlState = await loadSetStorySearchParams(searchParams);
	const queryClient = getQueryClient();
	await prefetchSetStory(queryClient, { day: urlState.day, zone: urlState.zone });

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<Suspense fallback={<SetStorySkeleton />}>
				<SetStoryClient />
			</Suspense>
		</HydrationBoundary>
	);
}
