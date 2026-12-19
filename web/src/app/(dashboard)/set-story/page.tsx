import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { requireSession } from '@/lib/auth/require-session';
import { explicitRangeOf } from '@/lib/nuqs/range-params';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchSetStory } from '@/services/sst/prefetch.server';
import { SetStorySkeleton } from './_components/states';
import { SetStoryClient } from './client';
import { loadSetStorySearchParams } from './search-params';

export const metadata: Metadata = {
	title: 'Crypto Set Story',
	description:
		'Set Story of the six charts per trading day and zone (the zone is chosen in the top bar, times in ET), every record shown.',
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
	// Prefetch only a one-day range given in the URL; a range or the default day loads on the client.
	const explicit = explicitRangeOf(urlState);
	await prefetchSetStory(queryClient, {
		day: explicit && explicit.start === explicit.end ? explicit.start : null,
		zone: urlState.zone,
	});

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<Suspense fallback={<SetStorySkeleton />}>
				<SetStoryClient />
			</Suspense>
		</HydrationBoundary>
	);
}
