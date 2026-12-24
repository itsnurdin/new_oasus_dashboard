import {
	LiveDayFreshness,
	LiveProvisionalBadge,
} from '@/components/data-freshness/live-day-freshness';
import { formatEtIso, liveCycleAlertsOf, openLiveDaysOutside } from '@/lib/live-day-status';
import { labelOf } from '@/lib/trading-day';
import type { SstLiveDay } from '@/types/sst';

interface LivePageStripProps {
	/** The live days as served (serving on only), newest first. */
	readonly days: readonly SstLiveDay[];
	/** The trading days the page range shows. */
	readonly shown: readonly string[];
}

/** LIVE-06: one compact line for an open live day the range does not show (e.g. the TD waiting for its finalize). */
function OpenDayLine({ day }: { day: SstLiveDay }) {
	const context = `${labelOf(day.tradingDay, day.zone)} (${day.tradingDay})`;
	return (
		<li
			data-slot="live-open-day"
			data-day={day.tradingDay}
			className="flex list-none flex-wrap items-center gap-2"
		>
			<span className="font-mono text-xs text-foreground tabular-nums">{context}</span>
			<LiveProvisionalBadge context={context} />
			<LiveDayFreshness day={day} context={context} />
			<span className="font-mono text-xs text-muted-foreground tabular-nums">
				{day.rowsProvisional} provisional · last closed minute{' '}
				{formatEtIso(day.lastClosedMinuteEt)}
			</span>
		</li>
	);
}

/**
 * D54 page-level live strip above the day blocks. The cycle alerts are cycle-level, so they show ONCE per page, from
 * the newest open live day (LIVE-03), never for a final day (LIVE-07), each stored text verbatim (LIVE-01: the worker
 * text already starts with `ALERT `; no prefix is added). A polite status region wraps a labelled list (LIVE-08). While
 * more than one live day is open, each open day outside the range gets a compact line (LIVE-06).
 */
export function LivePageStrip({ days, shown }: LivePageStripProps) {
	const cycle = liveCycleAlertsOf(days);
	const outside = openLiveDaysOutside(days, shown);
	if (!cycle && outside.length === 0) return null;
	const listLabel = cycle
		? `Alerts of the last live cycle ${formatEtIso(cycle.day.lastCycleAtEt)}`
		: '';
	return (
		<section
			data-slot="live-page-strip"
			aria-label="Live worker status, times ET"
			className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card px-4 py-2"
		>
			{outside.length > 0 ? (
				<ul
					aria-label="Open live days outside the range"
					className="m-0 flex flex-col gap-1 p-0"
				>
					{outside.map((day) => (
						<OpenDayLine key={day.tradingDay} day={day} />
					))}
				</ul>
			) : null}
			{cycle ? (
				<div data-slot="live-cycle-alerts" role="status" className="flex flex-col gap-1">
					<span className="font-mono text-xs text-muted-foreground tabular-nums">
						{listLabel}
					</span>
					<ul aria-label={listLabel} className="m-0 flex flex-col gap-1 p-0">
						{cycle.alerts.map((alert, index) => (
							<li
								// Alerts are stored text; the same text can repeat.
								// biome-ignore lint/suspicious/noArrayIndexKey: verbatim list, order is the key
								key={index}
								className="list-none font-mono text-xs text-foreground"
							>
								{alert}
							</li>
						))}
					</ul>
				</div>
			) : null}
		</section>
	);
}
