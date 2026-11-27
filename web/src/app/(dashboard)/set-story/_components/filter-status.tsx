'use client';

import { XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** "Showing N of M records · …" with Clear filters; rendered only while a filter is active. */
export function FilterStatus({
	shown,
	total,
	parts,
	onClear,
}: {
	shown: number;
	total: number;
	parts: readonly string[];
	onClear: () => void;
}) {
	return (
		<p
			data-slot="filter-status"
			aria-live="polite"
			className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground"
		>
			<span className="tabular-nums">
				Showing {shown} of {total} records
			</span>
			{parts.map((part) => (
				<span key={part}>· {part}</span>
			))}
			<Button variant="ghost" size="sm" onClick={onClear}>
				<XIcon data-icon="inline-start" />
				Clear filters
			</Button>
		</p>
	);
}
