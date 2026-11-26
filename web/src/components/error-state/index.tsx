'use client';

import { ChevronDownIcon, TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Error state for a route or a card: problem title, plain detail, an action (usually Retry) and a
 * collapsible technical section with a copyable reference. Never says "No data" for a failure.
 */
interface ErrorStateProps {
	title: string;
	description?: ReactNode;
	action?: ReactNode;
	/** Digest or problem instance id, shown so the operator can quote it. */
	reference?: string;
	/** Extra technical lines (status, type); collapsed by default. */
	details?: readonly string[];
	size?: 'default' | 'compact';
	className?: string;
}

export function ErrorState({
	title,
	description,
	action,
	reference,
	details,
	size = 'default',
	className,
}: ErrorStateProps) {
	const technical = [...(details ?? []), ...(reference ? [`Reference: ${reference}`] : [])];
	return (
		<div
			role="alert"
			data-slot="error-state"
			className={cn(
				'flex w-full max-w-lg flex-col items-center gap-4 self-center px-6 text-center',
				size === 'default' ? 'py-10' : 'py-6',
				className,
			)}
		>
			<span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
				<TriangleAlertIcon aria-hidden className="size-5" />
			</span>
			<div className="flex flex-col gap-1">
				<p className="text-sm font-semibold text-foreground">{title}</p>
				{description ? (
					<div className="text-xs text-muted-foreground">{description}</div>
				) : null}
			</div>
			{action ? <div className="flex items-center gap-2">{action}</div> : null}
			{technical.length > 0 ? (
				<details className="group w-full text-left">
					<summary className="flex cursor-pointer list-none items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground">
						Technical details
						<ChevronDownIcon
							aria-hidden
							className="size-3.5 transition-transform group-open:rotate-180"
						/>
					</summary>
					<pre className="mt-2 overflow-x-auto rounded-xl bg-muted p-3 font-mono text-[11px] whitespace-pre-wrap text-muted-foreground select-all">
						{technical.join('\n')}
					</pre>
				</details>
			) : null}
		</div>
	);
}
