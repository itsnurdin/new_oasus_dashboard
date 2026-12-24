import {
	LiveChartPillBadge,
	LiveDayFreshness,
	LiveProvisionalBadge,
	LiveSrPillBadge,
} from '@/components/data-freshness/live-day-freshness';
import { formatEtIso, liveChartPillsOf, liveSrPillsOf } from '@/lib/live-day-status';
import { labelOf } from '@/lib/trading-day';
import type { SstLiveDay } from '@/types/sst';

/**
 * D54: status strip of a live trading day on the Set Story page (P3, D-43): `LIVE · provisional` while the day is not
 * final, the data freshness, the last worker cycle in ET with offset, the row counts (withdrawn rows are counted, never
 * hidden: they stay readable in `oasus_v1.sst_live_withdrawn`), one pill per chart that is not ok and one info pill
 * per chart whose SR set was extended (D-44). The cycle alerts are page-level (`LivePageStrip`, LIVE-03), never here.
 */
export function LiveDayStatus({
	live,
	chart,
	noun = 'Live trading day',
}: {
	live: SstLiveDay;
	/** D-48 Single Story page: only this chart's pills (the page shows one chart). */
	chart?: string;
	noun?: string;
}) {
	const dayLabel = labelOf(live.tradingDay, live.zone);
	const context = `${dayLabel} (${live.tradingDay})`;
	const mine = <T extends { chart: string }>(pills: T[]) =>
		chart ? pills.filter((pill) => pill.chart === chart) : pills;
	const pills = live.isFinal ? [] : mine(liveChartPillsOf(live));
	const srPills = live.isFinal ? [] : mine(liveSrPillsOf(live));
	return (
		<section
			data-slot="live-day-status"
			data-day={live.tradingDay}
			aria-label={`${noun} ${context}, times ET`}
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
			{srPills.length > 0 ? (
				<ul
					aria-label={`SR sets extended on ${context}`}
					className="m-0 flex flex-wrap gap-2 p-0"
				>
					{srPills.map((pill) => (
						<li key={pill.chart} className="list-none">
							<LiveSrPillBadge pill={pill} />
						</li>
					))}
				</ul>
			) : null}
		</section>
	);
}
