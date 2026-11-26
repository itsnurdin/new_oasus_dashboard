import { cn } from '@/lib/utils';

/**
 * A numeric sst cell (`aq_num`, `pips`). Null renders an em dash, never 0. With `signed`, positive
 * values show `+x` in success and negative `-x` in destructive; zero stays neutral.
 */
interface AqNumProps {
	value: number | null | undefined;
	signed?: boolean;
	className?: string;
}

export function formatAqNum(value: number | null | undefined, signed = true): string {
	if (value === null || value === undefined) return '—';
	if (signed && value > 0) return `+${value}`;
	return String(value);
}

export function AqNum({ value, signed = true, className }: AqNumProps) {
	const empty = value === null || value === undefined;
	const tone = empty
		? 'text-muted-foreground'
		: signed && value > 0
			? 'text-success'
			: signed && value < 0
				? 'text-destructive'
				: 'text-foreground';
	return (
		<span data-slot="aq-num" className={cn('font-mono tabular-nums', tone, className)}>
			{formatAqNum(value, signed)}
			{empty ? <span className="sr-only"> (no value)</span> : null}
		</span>
	);
}
