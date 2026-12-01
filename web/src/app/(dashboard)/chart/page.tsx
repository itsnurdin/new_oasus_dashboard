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
import { calendarSpanOf } from '@/lib/trading-range';
import { prefetchPairCandles } from '@/services/pairs/prefetch.server';
import { prefetchPipeline } from '@/services/pipeline/prefetch.server';
import { ChartClient } from './client';
import { DEFAULT_TIMEFRAME, loadChartSearchParams } from './search-params';

export const metadata: Metadata = { title: 'Chart' };

/** Server entry: reads the URL state and prefetches the pipeline rows and candles of an explicit range. */
export default async function ChartPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
	await requireSession();
	const urlState = await loadChartSearchParams(searchParams);
	const queryClient = getQueryClient();
	const explicit = explicitRangeOf(urlState);
	if (explicit) {
		await Promise.all([
			prefetchPipeline(queryClient, {
				...calendarSpanOf(explicit),
				limit: PIPELINE_MAX_LIMIT,
			}),
			prefetchPairCandles(queryClient, {
				chart: urlState.chart ?? 'peth',
				from: explicit.start,
				to: explicit.end,
				tf: urlState.tf ?? DEFAULT_TIMEFRAME,
			}),
		]);
	}
	return (
		<PageShell>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
					<ChartClient />
				</Suspense>
			</HydrationBoundary>
		</PageShell>
	);
}
