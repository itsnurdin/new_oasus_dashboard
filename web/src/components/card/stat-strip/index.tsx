import type React from 'react';
import { cn } from '@/lib/utils';

/** Compact row of stats (reference StatStrip), wraps on phones instead of scrolling sideways. */
type Tone = 'default' | 'success' | 'warning' | 'destructive' | 'info';

export interface StatStripItem {
	label: string;
	value: React.ReactNode;
	unit?: string;
	tone?: Tone;
}

const TONE_CLASS: Record<Tone, string> = {
	default: 'text-foreground',
	success: 'text-success',
	warning: 'text-warning',
	destructive: 'text-destructive',
	info: 'text-info',
};

export function StatStrip({ items, className }: { items: StatStripItem[]; className?: string }) {
	return (
		<dl
			className={cn(
				'grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border/80 bg-border/60 shadow-2xs sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none',
				className,
			)}
		>
			{items.map((item) => (
				<div key={item.label} className="flex min-w-0 flex-col gap-1 bg-card px-4 py-3">
					<dt className="truncate text-xs text-muted-foreground">{item.label}</dt>
					<dd
						className={cn(
							'truncate font-mono text-sm font-semibold tabular-nums',
							TONE_CLASS[item.tone ?? 'default'],
						)}
					>
						{item.value}
						{item.unit ? (
							<span className="ml-1 text-muted-foreground">{item.unit}</span>
						) : null}
					</dd>
				</div>
			))}
		</dl>
	);
}
