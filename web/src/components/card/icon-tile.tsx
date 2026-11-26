import type React from 'react';
import { cn } from '@/lib/utils';

export type TileTone =
	| 'neutral'
	| 'primary'
	| 'info'
	| 'success'
	| 'warning'
	| 'destructive'
	| 'violet';

/** ciora 28px tinted icon tile (sidebar items, card headers, dialogs). */
const TONE_CLASS: Record<TileTone, string> = {
	neutral: 'bg-muted text-foreground',
	primary: 'bg-primary/15 text-foreground',
	info: 'bg-info/15 text-info',
	success: 'bg-success/15 text-success',
	warning: 'bg-warning/15 text-warning',
	destructive: 'bg-destructive/15 text-destructive',
	violet: 'bg-violet/15 text-violet',
};

interface IconTileProps {
	icon: React.ComponentType<{ className?: string }>;
	tone?: TileTone;
	className?: string;
}

export function IconTile({ icon: Icon, tone = 'primary', className }: IconTileProps) {
	return (
		<span
			aria-hidden
			className={cn(
				'inline-flex size-7 shrink-0 items-center justify-center rounded-lg',
				TONE_CLASS[tone],
				className,
			)}
		>
			<Icon className="size-4" />
		</span>
	);
}
