import type { Metadata } from 'next';
import { PageHeader, PageShell } from '@/components/page-header';
import { StatusClient } from './client';

export const metadata: Metadata = { title: 'Status' };

export default function StatusPage() {
	return (
		<PageShell>
			<PageHeader
				title="Status"
				description="Web container and data service reachability (read-only probe through the BFF)."
			/>
			<StatusClient />
		</PageShell>
	);
}
