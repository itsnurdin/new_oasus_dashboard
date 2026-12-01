import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import type { ChartId } from '@/config/charts';
import { cn } from '@/lib/utils';

/** What the markers on the candle chart mean (user decision C, 2026-12-01). */
export function ChartLegend({ chart }: { chart: ChartId }) {
	return (
		<ul
			aria-label="Marker legend"
			data-slot="chart-legend"
			className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground"
		>
			<li>
				<span aria-hidden>● </span>SST = Set Story record (System C)
			</li>
			<li>
				<span aria-hidden>■ </span>PIPE = Single Story pipeline row (System B)
			</li>
			<li>
				<span aria-hidden>▼ </span>Cycle = TpPdL / MRnE / MRn+0 / MCEND / cMCE
			</li>
			<li className="inline-flex items-center gap-1.5">
				<span aria-hidden className={cn('size-2 rounded-full', PAIR_DOT_CLASS[chart])} />
				colour = chart identity ({chart})
			</li>
			<li className="inline-flex items-center gap-1.5">
				<span aria-hidden className="size-2 rounded-full bg-not-in-prezone" />
				grey = not in Prezone yet
			</li>
			<li>number = records on that bar (SST, PIPE); Cycle shows event names</li>
			<li>Hover a bar for details</li>
		</ul>
	);
}
