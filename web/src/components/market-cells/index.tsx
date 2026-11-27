import { EggIcon, GhostIcon, TrophyIcon } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import type { DayZone } from '@/lib/trading-day';
import { cn } from '@/lib/utils';
import type { SignalClass } from '@/services/pairs/types';

/**
 * Cells shared by the result-table pages (Single Story, Crypto Test). Text renders verbatim; an
 * empty value renders an em dash, never `0` or "N/A".
 */
const ZONE_VARIANT: Record<DayZone, BadgeVariant> = { PreZone: 'violet', PostZone: 'info' };

const SIGNAL: Record<
	SignalClass,
	{ label: string; variant: BadgeVariant; icon: typeof TrophyIcon }
> = {
	winner: { label: 'Winner', variant: 'success', icon: TrophyIcon },
	eggva: { label: 'Eggva', variant: 'destructive', icon: EggIcon },
	ghost: { label: 'Ghost', variant: 'muted', icon: GhostIcon },
};

export function EmptyValue() {
	return <span className="text-muted-foreground">—</span>;
}

export function TextCell({ value, mono = false }: { value: string | null; mono?: boolean }) {
	if (value === null) return <EmptyValue />;
	return <span className={cn(mono && 'font-mono tabular-nums')}>{value}</span>;
}

export function ZoneBadge({ zone }: { zone: DayZone | null }) {
	if (!zone) return <EmptyValue />;
	return <Badge variant={ZONE_VARIANT[zone]}>{zone}</Badge>;
}

export function SignalBadge({ signal }: { signal: SignalClass }) {
	const { label, variant, icon: Icon } = SIGNAL[signal];
	return (
		<Badge variant={variant}>
			<Icon data-icon="inline-start" />
			{label}
		</Badge>
	);
}

/** AQ number: `+` prefix for positive values, success / destructive tone by sign, raw text kept. */
export function AqValue({ aqNum, aqText }: { aqNum: number | null; aqText: string | null }) {
	if (aqText === null) return <EmptyValue />;
	const tone =
		aqNum === null || aqNum === 0
			? 'text-muted-foreground'
			: aqNum > 0
				? 'text-success'
				: 'text-destructive';
	return (
		<span className={cn('font-mono font-semibold tabular-nums', tone)}>
			{aqNum !== null && aqNum > 0 ? '+' : ''}
			{aqText}
		</span>
	);
}

/** Time cell with day context: "YYYY-MM-DD HH:MM:SS" (wire text) plus the trading-day label. */
export function TimeCell({ time, dayLabel }: { time: string | null; dayLabel: string | null }) {
	if (time === null) return <EmptyValue />;
	return (
		<span className="flex flex-col">
			<span className="font-mono tabular-nums">{time}</span>
			{dayLabel ? (
				<span className="text-[10px] text-muted-foreground">{dayLabel}</span>
			) : null}
		</span>
	);
}
