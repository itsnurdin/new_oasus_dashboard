import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { Suspense } from 'react';
import { PageHeader, PageShell } from '@/components/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { requireSession } from '@/lib/auth/require-session';
import { getQueryClient } from '@/lib/query/get-client';
import { prefetchCryptoTest } from '@/services/crypto-test/prefetch.server';
import { CryptoTestClient } from './client';
import { loadCryptoTestSearchParams } from './search-params';

export const metadata: Metadata = { title: 'Crypto Test' };

/** Server entry: reads the URL state, prefetches the selected timezone variant, hands the cache over. */
export default async function CryptoTestPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	await requireSession();
	const { tz } = await loadCryptoTestSearchParams(searchParams);
	const queryClient = getQueryClient();
	await prefetchCryptoTest(queryClient, tz);

	return (
		<PageShell>
			<PageHeader
				title="Crypto Test"
				description="Forex result tables under crypto names, per timezone variant (live, refreshed every 30 s). Times show the selected timezone, UTC beneath."
			/>
			<HydrationBoundary state={dehydrate(queryClient)}>
				<Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
					<CryptoTestClient />
				</Suspense>
			</HydrationBoundary>
		</PageShell>
	);
}
