import type React from 'react';
import { IconTile, type TileTone } from '@/components/card/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** One KPI: label, mono tabular value, optional hint. Numbers never show `0` for a missing value. */
interface StatCardProps {
	label: string;
	value: React.ReactNode;
	hint?: React.ReactNode;
	icon?: React.ComponentType<{ className?: string }>;
	tone?: TileTone;
	loading?: boolean;
	className?: string;
}

export function StatCard({
	label,
	value,
	hint,
	icon,
	tone = 'neutral',
	loading = false,
	className,
}: StatCardProps) {
	return (
		<div
			data-slot="stat-card"
			className={cn(
				'flex min-w-0 flex-col gap-2 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs',
				className,
			)}
		>
			<div className="flex items-center gap-2">
				{icon ? <IconTile icon={icon} tone={tone} /> : null}
				<span className="truncate text-xs text-muted-foreground">{label}</span>
			</div>
			{loading ? (
				<Skeleton className="h-7 w-20" />
			) : (
				<span className="truncate font-mono text-2xl font-semibold text-foreground tabular-nums">
					{value ?? '—'}
				</span>
			)}
			{hint ? <span className="truncate text-xs text-muted-foreground">{hint}</span> : null}
		</div>
	);
}
