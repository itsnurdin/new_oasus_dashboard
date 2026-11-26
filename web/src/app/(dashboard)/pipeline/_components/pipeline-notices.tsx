import { TriangleAlertIcon } from 'lucide-react';
import type React from 'react';
import { chartById } from '@/config/charts';
import type { PipelineAll } from '@/services/pipeline/types';

function Notice({ children }: { children: React.ReactNode }) {
	return (
		<div
			role="status"
			className="flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-foreground"
		>
			<TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
			<div>{children}</div>
		</div>
	);
}

/** Row-limit (>= limit) and unmapped-key notices: rows the page may not show are named, never hidden silently. */
export function PipelineNotices({ data }: { data: PipelineAll }) {
	const { range } = data;
	return (
		<>
			{data.capped.length > 0 ? (
				<Notice>
					{data.capped.map((id) => chartById(id).label).join(', ')} reached the{' '}
					<span className="font-mono tabular-nums">
						{range.limit.toLocaleString('en-US')}
					</span>
					-row limit for{' '}
					<span className="font-mono tabular-nums">
						{range.from}..{range.to}
					</span>
					. The CSV may hold more rows: narrow the date range to see every row.
				</Notice>
			) : null}
			{data.unmapped.length > 0 ? (
				<Notice>
					The data service sent rows for keys outside the six charts:{' '}
					{data.unmapped.map((entry) => (
						<span key={entry.key} className="mr-2 font-mono">
							{entry.key} ({entry.count})
						</span>
					))}
				</Notice>
			) : null}
		</>
	);
}
