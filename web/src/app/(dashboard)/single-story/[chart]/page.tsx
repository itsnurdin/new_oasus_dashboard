import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { chartById, isChartId } from '@/config/charts';
import { PAIR_HISTORY_WINDOW } from '@/config/paging';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchPairHistory } from '@/services/pairs/prefetch.server';
import { loadSingleStorySearchParams } from '../search-params';
import { SingleStoryClient } from './client';

interface SingleStoryPageProps {
	params: Promise<{ chart: string }>;
	searchParams: Promise<SearchParams>;
}

export async function generateMetadata({
	params,
}: Pick<SingleStoryPageProps, 'params'>): Promise<Metadata> {
	const { chart } = await params;
	return { title: isChartId(chart) ? `Single Story · ${chart}` : 'Single Story' };
}

/** Server entry: validates the chart, parses the URL state, prefetches the history window. */
export default async function SingleStoryPage({ params, searchParams }: SingleStoryPageProps) {
	await requireSession();
	const { chart } = await params;
	if (!isChartId(chart)) notFound();
	// The URL state (q, range, limit, tz) only filters and formats the window on the client; parsing
	// it here keeps a bad value from reaching the client and fixes the server contract of rule 12.
	await loadSingleStorySearchParams(searchParams);
	const def = chartById(chart);
	const queryClient = getQueryClient();
	await prefetchPairHistory(queryClient, chart, PAIR_HISTORY_WINDOW);

	return (
		<PageShell>
			<PageHeader
				title={`Single Story · ${def.label}`}
				description={`Latest result rows of ${def.historyPair} (live, refreshed every 30 s). Times show the selected timezone, UTC beneath.`}
			/>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
					<SingleStoryClient chartId={chart} />
				</Suspense>
			</HydrationBoundary>
		</PageShell>
	);
}
