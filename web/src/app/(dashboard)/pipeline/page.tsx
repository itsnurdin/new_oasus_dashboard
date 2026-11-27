import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchPipeline } from '@/services/pipeline/prefetch.server';
import { PipelineClient } from './client';
import { loadPipelineSearchParams } from './search-params';

export const metadata: Metadata = { title: 'Pipeline' };

/** Server entry: reads the URL state, prefetches the date range of all six charts, hands the cache over. */
export default async function PipelinePage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	await requireSession();
	const { from, to } = await loadPipelineSearchParams(searchParams);
	const queryClient = getQueryClient();
	await prefetchPipeline(queryClient, { from, to, limit: PIPELINE_MAX_LIMIT });

	return (
		<PageShell>
			<PageHeader
				title="Pipeline"
				description="System B Single Story CSV rows per chart (read-only), filtered by calendar date. Times are UTC."
			/>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
					<PipelineClient />
				</Suspense>
			</HydrationBoundary>
		</PageShell>
	);
}
