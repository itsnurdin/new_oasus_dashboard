'use client';

import { CHARTS } from '@/config/charts';
import { cn } from '@/lib/utils';
import { isChartVisible, usePairFilter, visibleCount } from '@/stores/pair-filter';
import { PAIR_DOT_CLASS } from './pair-style';

const CHIP =
	'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 font-mono text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/**
 * Legend of the six charts: toggle buttons (aria-pressed) that mirror the TelemetryDesk pair cards
 * through the shared pair-filter store. Shows "N of 6 charts" and a "Show all" control.
 */
export function LegendChips({ className }: { className?: string }) {
	const hidden = usePairFilter((state) => state.hidden);
	const toggle = usePairFilter((state) => state.toggle);
	const showAll = usePairFilter((state) => state.showAll);
	const visible = visibleCount(hidden);

	return (
		<fieldset
			data-slot="legend-chips"
			className={cn('m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0', className)}
		>
			<legend className="sr-only">Charts shown</legend>
			<span aria-hidden className="text-xs text-muted-foreground">
				Row color = chart pair
			</span>
			{CHARTS.map(({ id }) => {
				const on = isChartVisible(hidden, id);
				return (
					<button
						key={id}
						type="button"
						aria-pressed={on}
						title={`${on ? 'Hide' : 'Show'} ${id}`}
						onClick={() => toggle(id)}
						className={cn(
							CHIP,
							on
								? 'border-border bg-card text-foreground'
								: 'border-dashed border-border bg-transparent text-muted-foreground line-through',
						)}
					>
						<span
							aria-hidden
							className={cn(
								'size-2 rounded-full',
								PAIR_DOT_CLASS[id],
								!on && 'opacity-40',
							)}
						/>
						{id}
					</button>
				);
			})}
			<span className="font-mono text-xs text-muted-foreground tabular-nums">
				{visible} of {CHARTS.length} charts
			</span>
			{visible < CHARTS.length ? (
				<button
					type="button"
					onClick={showAll}
					className="inline-flex h-7 items-center rounded-full border border-border bg-card px-2.5 text-xs outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					Show all
				</button>
			) : null}
		</fieldset>
	);
}
