import type { ChartDef } from '@/config/charts';
import { cn } from '@/lib/utils';

/**
 * Chart identity: a mono two-letter tile (venue + asset initials, e.g. PE for Polygon ETH), the
 * chart id verbatim (`peth`) and an optional venue caption. A pair outside the six shows its raw
 * pair name with a "?" tile, never hidden.
 */
interface ChartBadgeProps {
	chart: ChartDef | undefined;
	pair: string;
	showVenue?: boolean;
	className?: string;
}

export function chartInitials(chart: ChartDef): string {
	return `${chart.venue.charAt(0).toLocaleUpperCase('en')}${chart.asset.charAt(0)}`;
}

export function ChartBadge({ chart, pair, showVenue = false, className }: ChartBadgeProps) {
	return (
		<span
			data-slot="chart-badge"
			className={cn('inline-flex min-w-0 items-center gap-2', className)}
		>
			<span
				aria-hidden
				className={cn(
					'inline-flex size-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-semibold',
					chart ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground',
				)}
			>
				{chart ? chartInitials(chart) : '?'}
			</span>
			<span className="flex min-w-0 flex-col">
				<span className="truncate font-mono text-sm font-semibold text-foreground">
					{chart ? chart.id : pair}
				</span>
				{showVenue ? (
					<span className="truncate text-xs text-muted-foreground">
						{chart ? `${chart.venue} · ${pair}` : 'Unknown pair'}
					</span>
				) : null}
			</span>
		</span>
	);
}
