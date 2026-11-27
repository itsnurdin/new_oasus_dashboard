'use client';

import { PAIR_DOT_CLASS } from '@/components/pair-filter/pair-style';
import { CHARTS, type ChartId } from '@/config/charts';
import { cn } from '@/lib/utils';

/** Chart selector: one pressed button per chart (the TelemetryDesk writes the same URL state). */
export function ChartTabs({
	value,
	onChange,
}: {
	value: ChartId;
	onChange: (id: ChartId) => void;
}) {
	return (
		<fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
			<legend className="sr-only">Select chart</legend>
			{CHARTS.map(({ id }) => (
				<button
					key={id}
					type="button"
					aria-pressed={id === value}
					onClick={() => onChange(id)}
					className={cn(
						'inline-flex h-8 items-center gap-2 rounded-full border px-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11',
						id === value
							? 'border-primary bg-primary/15 font-semibold text-foreground'
							: 'border-border bg-card text-muted-foreground hover:bg-raised',
					)}
				>
					<span aria-hidden className={cn('size-2.5 rounded-full', PAIR_DOT_CLASS[id])} />
					{id}
				</button>
			))}
		</fieldset>
	);
}
