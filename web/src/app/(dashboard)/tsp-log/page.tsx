import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { requireSession } from '@/lib/auth/require-session';
import { explicitRangeOf } from '@/lib/nuqs/range-params';
import { getQueryClient } from '@/lib/query/get-client';
import { nonDefaultZone } from '@/lib/trading-day';
import { calendarSpanOf } from '@/lib/trading-range';
import { prefetchPipeline } from '@/services/pipeline/prefetch.server';
import { PipelineClient } from './client';
import { loadPipelineSearchParams } from './search-params';

const zoneParamOf = (zone: string | null) => {
	const active = nonDefaultZone(zone);
	return active === undefined ? {} : { zone: active };
};

export const metadata: Metadata = { title: 'TSP Log' };

/** Server entry: reads the URL state, prefetches the date range of all six charts, hands the cache over. */
export default async function TspLogPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	await requireSession();
	const urlState = await loadPipelineSearchParams(searchParams);
	const queryClient = getQueryClient();
	// Prefetch only when the URL names the range; the default day is resolved on the client.
	const explicit = explicitRangeOf(urlState);
	if (explicit) {
		await prefetchPipeline(queryClient, {
			...calendarSpanOf(explicit, urlState.zone),
			limit: PIPELINE_MAX_LIMIT,
			// Only a non-default zone enters the request and the key: a Zone 1 prefetch is exactly what it was.
			...zoneParamOf(urlState.zone),
		});
	}

	return (
		<PageShell>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
					<PipelineClient />
				</Suspense>
			</HydrationBoundary>
		</PageShell>
	);
}
