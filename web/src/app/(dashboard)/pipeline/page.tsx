import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { PipelineClient } from './client';

export const metadata: Metadata = { title: 'Pipeline' };

export default function PipelinePage() {
	return (
		<PageShell>
			<PageHeader
				title="Pipeline"
				description="System B Single Story CSV rows per chart (read-only), filtered by calendar date."
			/>
			<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
				<PipelineClient />
			</Suspense>
		</PageShell>
	);
}
