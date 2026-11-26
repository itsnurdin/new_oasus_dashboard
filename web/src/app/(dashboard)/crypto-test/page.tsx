import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { CryptoTestClient } from './client';

export const metadata: Metadata = { title: 'Crypto Test' };

export default function CryptoTestPage() {
	return (
		<PageShell>
			<PageHeader
				title="Crypto Test"
				description="Forex result tables under crypto names, per timezone variant (live, refreshed every 30 s)."
			/>
			<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
				<CryptoTestClient />
			</Suspense>
		</PageShell>
	);
}
