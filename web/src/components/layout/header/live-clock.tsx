'use client';

import { useNow } from '@/hooks/use-now';
import { labelOf, tradingDayOf, zoneOf } from '@/lib/trading-day';

const CLOCK_INTERVAL_MS = 1000;

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hour12: false,
	timeZone: 'UTC',
});

/** Header clock: UTC time plus the current trading day label and zone (one clock everywhere). */
export function LiveClock() {
	const now = useNow(CLOCK_INTERVAL_MS);

	return (
		<p className="flex items-center gap-2 text-xs text-muted-foreground">
			<span aria-hidden className="size-1.5 rounded-full bg-success" />
			<time
				dateTime={now === null ? undefined : new Date(now).toISOString()}
				className="min-w-[8ch] font-mono text-foreground tabular-nums"
			>
				{now === null ? '--:--:--' : TIME_FORMAT.format(now)}
			</time>
			<span>UTC</span>
			{now === null ? null : (
				<span className="hidden font-mono lg:inline">
					{labelOf(tradingDayOf(now))} · {zoneOf(now)}
				</span>
			)}
		</p>
	);
}
