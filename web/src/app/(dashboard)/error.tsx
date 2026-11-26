'use client';

import { RefreshCwIcon } from 'lucide-react';
import { useEffect } from 'react';
import { ErrorState } from '@/components/error-state';
import { PageShell } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { toProblemError } from '@/lib/api/problem';

type Props = {
	error: Error & { digest?: string };
	reset: () => void;
};

/** Route-level error boundary for every dashboard page: retry + copyable reference. */
export default function DashboardError({ error, reset }: Props) {
	useEffect(() => {
		console.error(error);
	}, [error]);
	const problem = toProblemError(error);

	return (
		<PageShell className="items-center justify-center">
			<ErrorState
				title={problem.title}
				description={problem.detail || 'This page could not be shown.'}
				reference={error.digest}
				details={[`Status: ${problem.status === 0 ? 'no response' : problem.status}`]}
				action={
					<Button variant="outline" onClick={reset}>
						<RefreshCwIcon data-icon="inline-start" />
						Try again
					</Button>
				}
			/>
		</PageShell>
	);
}
