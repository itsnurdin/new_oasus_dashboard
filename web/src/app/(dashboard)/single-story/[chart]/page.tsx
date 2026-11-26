import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { chartById, isChartId } from '@/config/charts';
import { SingleStoryClient } from './client';

interface SingleStoryPageProps {
	params: Promise<{ chart: string }>;
}

export async function generateMetadata({ params }: SingleStoryPageProps): Promise<Metadata> {
	const { chart } = await params;
	return { title: isChartId(chart) ? `Single Story · ${chart}` : 'Single Story' };
}

export default async function SingleStoryPage({ params }: SingleStoryPageProps) {
	const { chart } = await params;
	if (!isChartId(chart)) notFound();
	const def = chartById(chart);
	return (
		<PageShell>
			<PageHeader
				title={`Single Story · ${def.label}`}
				description={`Latest result rows of ${def.historyPair} (live, refreshed every 30 s). Times are UTC.`}
			/>
			<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
				<SingleStoryClient chartId={chart} />
			</Suspense>
		</PageShell>
	);
}
