import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import type { ChartDef } from '@/config/charts';
import { cn } from '@/lib/utils';

/** Chart chip: pair colour dot plus the chart id as text (identity, never pass/fail). */
export function PairChip({ chart, label }: { chart: ChartDef | undefined; label: string }) {
	return (
		<span
			data-slot="pair-chip"
			className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-0.5 font-mono text-xs text-foreground"
		>
			<span
				aria-hidden
				className={cn(
					'size-2 rounded-full',
					chart ? PAIR_DOT_CLASS[chart.id] : 'bg-muted-foreground',
				)}
			/>
			{label}
		</span>
	);
}
