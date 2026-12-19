'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import { StatusBadge } from '@/components/status-badge';
import type { PairSummary } from '@/lib/desk-summary';
import { withRange } from '@/lib/nuqs/range-params';
import { withZone } from '@/lib/nuqs/zone-params';
import { cn } from '@/lib/utils';
import { routes } from '@/routes';

/**
 * One pair card. The card is a plain container; the visibility toggle and the Chart link are
 * siblings (never nested interactive elements) and both are keyboard operable.
 */
export function PairCard({
	summary,
	visible,
	onToggle,
	selection,
}: {
	summary: PairSummary;
	visible: boolean;
	onToggle: () => void;
	/** Chart page only: the card's second control selects this chart for the canvas. */
	selection?: { selected: boolean; onSelect: () => void };
}) {
	const { id, count, lastStatus, lastTime } = summary;
	const search = useSearchParams();
	return (
		<li
			data-slot="pair-card"
			data-chart={id}
			className={cn(
				'flex items-stretch gap-1 rounded-xl border border-border bg-card',
				// Hidden state: dashed border and a faded dot; the text stays at full contrast (AA).
				!visible && 'border-dashed',
			)}
		>
			<button
				type="button"
				aria-pressed={visible}
				title={`${visible ? 'Hide' : 'Show'} ${id}`}
				onClick={onToggle}
				className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
			>
				<span className="flex items-center justify-between gap-2">
					<span className="flex items-center gap-2 font-mono text-sm font-semibold">
						<span
							aria-hidden
							className={cn(
								'size-2.5 rounded-full',
								PAIR_DOT_CLASS[id],
								!visible && 'opacity-40',
							)}
						/>
						{id}
					</span>
					<span className="font-mono text-xs text-muted-foreground tabular-nums">
						{count} {count === 1 ? 'record' : 'records'}
					</span>
				</span>
				<span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
					<StatusBadge status={lastStatus} />
					{lastTime ? (
						<span className="font-mono tabular-nums">{lastTime} ET</span>
					) : null}
				</span>
			</button>
			{selection ? (
				<button
					type="button"
					aria-pressed={selection.selected}
					aria-label={`${selection.selected ? 'Selected' : 'Select'} chart ${id}`}
					title={`Show ${id} on the chart`}
					onClick={selection.onSelect}
					className={cn(
						'flex items-center self-center rounded-full px-2.5 py-1 text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
						selection.selected
							? 'bg-primary/15 font-semibold text-foreground'
							: 'text-foreground underline underline-offset-2',
					)}
				>
					{selection.selected ? 'Selected' : 'Select'}
				</button>
			) : (
				<Link
					href={withZone(withRange(routes.web.singleStory.chart(id), search), search)}
					aria-label={`Chart ${id}`}
					title={`Open ${id} in Single Story`}
					className="flex items-center self-center rounded-full px-2.5 py-1 text-xs text-foreground underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring"
				>
					Chart
				</Link>
			)}
		</li>
	);
}
