import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { isChartId } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { requireSession } from '@/lib/auth/require-session';
import { explicitRangeOf } from '@/lib/nuqs/range-params';
import { getQueryClient } from '@/lib/query/get-client';
import { calendarSpanOf } from '@/lib/trading-range';
import { prefetchPipeline } from '@/services/pipeline/prefetch.server';
import { DEFAULT_ZONE } from '@/services/sst/mappers';
import { prefetchSetStory } from '@/services/sst/prefetch.server';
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

/**
 * Server entry: validates the chart, parses the URL state and prefetches the range given in the
 * URL (the sst lookups plus the day of a one-day range, and the pipeline rows). Without an explicit
 * range the default day resolves on the client.
 */
export default async function SingleStoryPage({ params, searchParams }: SingleStoryPageProps) {
	await requireSession();
	const { chart } = await params;
	if (!isChartId(chart)) notFound();
	const urlState = await loadSingleStorySearchParams(searchParams);
	const queryClient = getQueryClient();
	const explicit = explicitRangeOf(urlState);
	await Promise.all([
		prefetchSetStory(queryClient, {
			day: explicit && explicit.start === explicit.end ? explicit.start : null,
			zone: DEFAULT_ZONE,
		}),
		explicit
			? prefetchPipeline(queryClient, {
					...calendarSpanOf(explicit),
					limit: PIPELINE_MAX_LIMIT,
				})
			: Promise.resolve(),
	]);

	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
				<SingleStoryClient chartId={chart} />
			</Suspense>
		</HydrationBoundary>
	);
}
