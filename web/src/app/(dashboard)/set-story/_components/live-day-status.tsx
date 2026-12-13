import {
	LiveChartPillBadge,
	LiveDayFreshness,
	LiveProvisionalBadge,
} from '@/components/data-freshness/live-day-freshness';
import { formatEtIso, liveChartPillsOf } from '@/lib/live-day-status';
import { labelOf } from '@/lib/trading-day';
import type { SstLiveDay } from '@/types/sst';

/**
 * D54: status strip of a live trading day on the Set Story page (P3, D-43): `LIVE · provisional` while the day is not
 * final, the data freshness, the last worker cycle in ET with offset, the row counts (withdrawn rows are counted, never
 * hidden: they stay readable in `oasus_v1.sst_live_withdrawn`), one pill per chart that is not ok, and the alerts of
 * the last cycle verbatim (O-2: no push channel, the page and the logs carry the alerts).
 */
export function LiveDayStatus({ live }: { live: SstLiveDay }) {
	const dayLabel = labelOf(live.tradingDay);
	const context = `${dayLabel} (${live.tradingDay})`;
	const pills = live.isFinal ? [] : liveChartPillsOf(live);
	return (
		<section
			data-slot="live-day-status"
			data-day={live.tradingDay}
			aria-label={`Live trading day ${context}, times ET`}
			className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card px-4 py-2"
		>
			<div className="flex flex-wrap items-center gap-2">
				{live.isFinal ? null : <LiveProvisionalBadge context={context} />}
				<LiveDayFreshness day={live} context={context} />
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					last cycle {formatEtIso(live.lastCycleAtEt)} · last closed minute{' '}
					{formatEtIso(live.lastClosedMinuteEt)}
					{live.outcome ? ` · outcome ${live.outcome}` : ''}
				</span>
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					{live.rowsServed} served · {live.rowsProvisional} provisional ·{' '}
					{live.rowsWithdrawn} withdrawn
				</span>
			</div>
			{pills.length > 0 ? (
				<ul
					aria-label={`Charts not ok on ${context}`}
					className="m-0 flex flex-wrap gap-2 p-0"
				>
					{pills.map((pill) => (
						<li key={pill.chart} className="list-none">
							<LiveChartPillBadge pill={pill} />
						</li>
					))}
				</ul>
			) : null}
			{live.alerts.length > 0 ? (
				<ul role="alert" className="m-0 flex flex-col gap-1 p-0">
					{live.alerts.map((alert, index) => (
						<li
							// Alerts are stored text; the same text can repeat.
							// biome-ignore lint/suspicious/noArrayIndexKey: verbatim list, order is the key
							key={index}
							className="list-none font-mono text-xs text-foreground"
						>
							ALERT {alert}
						</li>
					))}
				</ul>
			) : null}
		</section>
	);
}
