import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { behaviour } from '@/config/behaviour';
import { SetStorySkeleton } from '../_components/states';
import { WinnersClient } from './client';

export const metadata: Metadata = {
	title: 'Set Story winners (legacy)',
	description:
		'Legacy winners view of the sst table, kept behind a flag until "winner" is redefined (D8).',
};

/** Legacy winners view (D8). Off unless `behaviour.winners`; the route 404s when the flag is off. */
export default function WinnersPage() {
	if (!behaviour.winners) notFound();
	return (
		<Suspense fallback={<SetStorySkeleton />}>
			<WinnersClient />
		</Suspense>
	);
}
