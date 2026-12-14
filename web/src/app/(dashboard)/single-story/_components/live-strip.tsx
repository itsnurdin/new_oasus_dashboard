import { LiveDayStatus } from '@/app/(dashboard)/set-story/_components/live-day-status';
import { LivePageStrip } from '@/app/(dashboard)/set-story/_components/live-page-strip';
import type { ChartId } from '@/config/charts';
import { liveCycleAlertsOf, openLiveDaysOutside } from '@/lib/live-day-status';
import type { TradingDay } from '@/lib/trading-day';
import { liveDaysOf } from '@/services/sst/mappers';
import type { PipelineLiveStatus } from '@/types/pipeline';

interface SingleStoryLiveStripProps {
	readonly chart: ChartId;
	/** The live Single Story status (D-48); undefined while unknown or after a 503 (ledger not installed). */
	readonly live: PipelineLiveStatus | undefined;
	/** The trading days the page range shows. */
	readonly shown: readonly TradingDay[];
}

/**
 * D-48 live strip of the Single Story page: one status strip per live trading day of the range (`LIVE · provisional`
 * while not final, freshness, last cycle in ET with offset, pipeline row counts, the pill of this chart only), then
 * the page-level strip of the Set Story page: the cycle alerts ONCE (verbatim, polite status region) and a compact
 * line per open live day outside the range. Nothing renders while serving is off.
 */
export function SingleStoryLiveStrip({ chart, live, shown }: SingleStoryLiveStripProps) {
	const days = liveDaysOf(live);
	const inRange = days.filter((day) => shown.includes(day.tradingDay));
	if (
		inRange.length === 0 &&
		!liveCycleAlertsOf(days) &&
		openLiveDaysOutside(days, shown).length === 0
	) {
		return null;
	}
	return (
		<div data-slot="single-story-live" className="flex flex-col gap-2">
			{inRange.map((day) => (
				<LiveDayStatus
					key={day.tradingDay}
					live={day}
					chart={chart}
					noun="Live Single Story trading day"
				/>
			))}
			<LivePageStrip days={days} shown={shown} />
		</div>
	);
}
