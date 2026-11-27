import type { Metadata } from 'next';
import { EmptyState } from '@/components/empty-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { requireSession } from '@/lib/auth/require-session';

export const metadata: Metadata = { title: 'Setting' };

/** Placeholder until the Setting phase: theme, density, pair colours and filter reset come later. */
export default async function SettingPage() {
	await requireSession();
	return (
		<PageShell>
			<PageHead title="Setting" info="Display preferences of this browser." range={false} />
			<EmptyState
				kind="empty"
				framed
				title="Settings are not built yet"
				description="Theme is available from the top bar until this page arrives."
			/>
		</PageShell>
	);
}
