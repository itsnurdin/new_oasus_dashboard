import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import type { ChartId } from '@/config/charts';
import { LIGHTWEIGHT_CHARTS_CREDIT } from '@/config/credits';
import { cn } from '@/lib/utils';

/** What the lanes under the candles mean (D27, D28), the spread and the chart library credit (D29). */
export function ChartLegend({ chart }: { chart: ChartId }) {
	return (
		<ul
			aria-label="Marker legend"
			data-slot="chart-legend"
			className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0 text-xs text-muted-foreground"
		>
			<li>Candles stay clean; every record sits in the lanes below them</li>
			<li>
				Cycle lane = TpPdL / MRnE / MRn+0 / MCEND / cMCE (dashed = TpPdL anchor, bold = MC
				end)
			</li>
			<li>
				<span aria-hidden>● </span>SST = Set Story record (System C)
			</li>
			<li>
				<span aria-hidden>■ </span>PIPE = Single Story pipeline row (System B)
			</li>
			<li>number = records on that bar</li>
			<li className="inline-flex items-center gap-1.5">
				<span aria-hidden className={cn('size-2 rounded-full', PAIR_DOT_CLASS[chart])} />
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
				<span aria-hidden className="h-3 w-0 border-l border-dashed border-foreground/50" />
				TpPdL origin of the active bar
			</li>
			<li>Spread = MT5 points of the bar's last minute (fx, amarkets); Polygon has none</li>
			<li>
				Charts by{' '}
				<a
					href={LIGHTWEIGHT_CHARTS_CREDIT.href}
					target="_blank"
					rel="noopener noreferrer"
					className="underline underline-offset-2 hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				>
					{LIGHTWEIGHT_CHARTS_CREDIT.label}
				</a>
			</li>
		</ul>
	);
}
