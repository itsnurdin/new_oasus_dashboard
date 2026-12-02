'use client';

import { InfoIcon, XIcon } from 'lucide-react';
import { useEffect } from 'react';
import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import type { ChartId } from '@/config/charts';
import { LIGHTWEIGHT_CHARTS_CREDIT } from '@/config/credits';
import { cn } from '@/lib/utils';
import { useChartLegendStore } from '@/stores/chart-legend';

const TOGGLE =
	'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11';

/** Toolbar button that shows / hides the legend panel, like the TelemetryDesk toggle. */
export function LegendToggle() {
	const open = useChartLegendStore((state) => state.open);
	const toggle = useChartLegendStore((state) => state.toggle);
	return (
		<button
			type="button"
			aria-pressed={open}
			aria-label="Legend"
			title={open ? 'Hide legend' : 'Show legend'}
			onClick={toggle}
			className={cn(
				TOGGLE,
				open
					? 'border-primary bg-primary/15 font-semibold text-foreground'
					: 'border-border bg-card text-muted-foreground',
			)}
		>
			<InfoIcon aria-hidden className="size-3.5" />
			Legend
		</button>
	);
}

/**
 * What the lanes under the candles mean (D27, D28) and the spread (D29), in a panel that hides like
 * the TelemetryDesk: hidden by default, X hides it, the toolbar Legend button shows it; the choice is
 * kept in the browser. Renders nothing while hidden.
 */
export function ChartLegend({ chart }: { chart: ChartId }) {
	const open = useChartLegendStore((state) => state.open);
	const hide = useChartLegendStore((state) => state.hide);
	useEffect(() => {
		void useChartLegendStore.persist.rehydrate();
	}, []);
	if (!open) return null;
	return (
		<section
			aria-label="Chart legend"
			data-slot="chart-legend-panel"
			className="flex items-start justify-between gap-2 rounded-xl border border-border bg-card p-3"
		>
			<div className="flex min-w-0 flex-col gap-1.5">
				<h2 className="m-0 text-sm font-semibold">Legend</h2>
				<ul
					aria-label="Marker legend"
					data-slot="chart-legend"
					className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground"
				>
					<li>Candles stay clean; every record sits in the lanes below them</li>
					<li>
						Cycle lane = TpPdL / MRnE / MRn+0 / MCEND / cMCE (dashed = TpPdL anchor,
						bold = MC end)
					</li>
					<li>
						<span aria-hidden>● </span>SST = Set Story record (System C)
					</li>
					<li>
						<span aria-hidden>■ </span>PIPE = Single Story pipeline row (System B)
					</li>
					<li>number = records on that bar</li>
					<li className="inline-flex items-center gap-1.5">
						<span
							aria-hidden
							className={cn('size-2 rounded-full', PAIR_DOT_CLASS[chart])}
						/>
						colour = chart identity ({chart})
					</li>
					<li className="inline-flex items-center gap-1.5">
						<span aria-hidden className="size-2 rounded-full bg-not-in-prezone" />
						grey = not in Prezone yet
					</li>
					<li className="inline-flex items-center gap-1.5">
						<span aria-hidden className="h-3 w-px bg-primary" />
						pinned bar
					</li>
					<li className="inline-flex items-center gap-1.5">
						<span
							aria-hidden
							className="h-3 w-0 border-l border-dashed border-foreground/50"
						/>
						TpPdL origin of the active bar
					</li>
					<li>
						Spread = MT5 points of the bar's last minute (fx, amarkets); Polygon has
						none
					</li>
				</ul>
			</div>
			<button
				type="button"
				aria-label="Hide legend"
				title="Hide legend"
				onClick={hide}
				className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
			>
				<XIcon aria-hidden className="size-4" />
			</button>
		</section>
	);
}

/**
 * The lightweight-charts credit (Apache-2.0 asks for an attribution link, D29). It stays visible
 * whether the legend is shown or hidden.
 */
export function ChartCredit() {
	return (
		<p data-slot="chart-credit" className="m-0 text-xs text-muted-foreground">
			Charts by{' '}
			<a
				href={LIGHTWEIGHT_CHARTS_CREDIT.href}
				target="_blank"
				rel="noopener noreferrer"
				className="underline underline-offset-2 hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			>
				{LIGHTWEIGHT_CHARTS_CREDIT.label}
			</a>
		</p>
	);
}
