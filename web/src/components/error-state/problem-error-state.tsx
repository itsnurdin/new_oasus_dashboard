'use client';

import { RefreshCwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { problemReference, toProblemError } from '@/lib/api/problem';
import { ErrorState } from './index';

/** ErrorState for any thrown value (query error, route error): maps it through toProblemError. */
export function ProblemErrorState({
	error,
	onRetry,
	size,
}: {
	error: unknown;
	onRetry?: () => void;
	size?: 'default' | 'compact';
}) {
	const problem = toProblemError(error);
	return (
		<ErrorState
			size={size}
			title={problem.title}
			description={problem.detail || undefined}
			reference={problemReference(problem)}
			details={[
				`Status: ${problem.status === 0 ? 'no response' : problem.status}`,
				`Type: ${problem.type}`,
			]}
			action={
				onRetry ? (
					<Button variant="outline" onClick={onRetry}>
						<RefreshCwIcon data-icon="inline-start" />
						Retry
					</Button>
				) : undefined
			}
		/>
	);
}
