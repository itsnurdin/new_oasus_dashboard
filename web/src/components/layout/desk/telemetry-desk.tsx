'use client';

import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import { StatusBadge } from '@/components/status-badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { CHARTS, type ChartId } from '@/config/charts';
import type { ActivityRow, PairSummary } from '@/lib/desk-summary';
import { cn } from '@/lib/utils';
import { useDeskStore } from '@/stores/desk';
import { isChartVisible, usePairFilter, visibleCount } from '@/stores/pair-filter';
import { PairCard } from './pair-card';

interface TelemetryDeskProps {
	summaries: readonly PairSummary[];
	activity: readonly ActivityRow[];
	loading: boolean;
	/** On the Chart page: the selected chart; a card then selects it instead of linking to Single Story. */
	selection?: { chart: ChartId; onSelect: (id: ChartId) => void };
}

/**
 * Right panel: six pair cards (count, last status, visibility toggle, Chart link), a text filter
 * and the latest activity as one row per pair. The pair visibility is the shared pair-filter store.
 */
export function TelemetryDesk({ summaries, activity, loading, selection }: TelemetryDeskProps) {
	const [query, setQuery] = useState('');
	const hidden = usePairFilter((state) => state.hidden);
	const toggle = usePairFilter((state) => state.toggle);
	const hide = useDeskStore((state) => state.hide);
	const needle = query.trim().toLowerCase();
	const cards = summaries.filter((summary) => summary.id.includes(needle));

	return (
		<aside
			aria-label="TelemetryDesk"
			data-slot="telemetry-desk"
			className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card/60 p-4"
		>
			<div className="flex items-start justify-between gap-2">
				<div className="flex flex-col gap-0.5">
					<h2 className="text-sm font-extrabold">TelemetryDesk</h2>
					<p className="font-mono text-xs text-muted-foreground tabular-nums">
						{visibleCount(hidden)} / {CHARTS.length} charts shown
					</p>
				</div>
				<button
					type="button"
					aria-label="Hide TelemetryDesk"
					title="Hide TelemetryDesk"
					onClick={hide}
					className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
				>
					<XIcon aria-hidden className="size-4" />
				</button>
			</div>
			<Input
				type="search"
				aria-label="Filter pairs in TelemetryDesk"
				placeholder="Filter pairs..."
				value={query}
				onChange={(event) => setQuery(event.target.value)}
			/>
			{loading ? (
				<Skeleton className="h-40 w-full rounded-xl" />
			) : (
				<ul className="m-0 flex list-none flex-col gap-2 p-0">
					{cards.map((summary) => (
						<PairCard
							key={summary.id}
							summary={summary}
							visible={isChartVisible(hidden, summary.id)}
							onToggle={() => toggle(summary.id)}
							selection={
								selection
									? {
											selected: selection.chart === summary.id,
											onSelect: () => selection.onSelect(summary.id),
										}
									: undefined
							}
						/>
					))}
					{cards.length === 0 ? (
						<li className="text-xs text-muted-foreground">
							No pair matches "{query}".
						</li>
					) : null}
				</ul>
			)}
			<section aria-label="Latest activity" className="flex flex-col gap-2">
				<h3 className="text-xs font-semibold text-muted-foreground">Latest activity</h3>
				{activity.length === 0 && !loading ? (
					<p className="text-xs text-muted-foreground">No data in the active range.</p>
				) : (
					<ul className="m-0 flex list-none flex-col gap-1.5 p-0">
						{activity.map((row) => (
							<li
								key={row.id}
								title={row.context}
								data-context={row.context}
								className={cn(
									'flex flex-wrap items-center gap-1.5 rounded-lg border border-border px-2 py-1.5 text-xs',
								)}
							>
								<span
									aria-hidden
									className={cn('size-2 rounded-full', PAIR_DOT_CLASS[row.id])}
								/>
								<span className="font-mono font-semibold">{row.id}</span>
								<span className="font-mono">{row.storyAction}</span>
								<StatusBadge status={row.status} />
							</li>
						))}
					</ul>
				)}
			</section>
		</aside>
	);
}
