import { dayCutText } from '@/lib/trading-day';
import { Tile } from '../../set-story/_components/kpi-strip';
import type { SetStoryKpis } from '../../set-story/_lib/stats';

/**
 * Four left-aligned stat tiles of one chart (D22): records, active status, Magnetic Cycles (MC)
 * with the day-cut crossing note (D41: a row is listed on its owner day only, so no MC is carried over), last record.
 * No icon badges, no filler tile.
 */
export function SingleKpis({
	kpis,
	mcCount,
	crossing,
	zone,
}: {
	kpis: SetStoryKpis;
	mcCount: number;
	/** MCs of the range that own a row past the day cut (tail). */
	crossing: number;
	/** Zone of the page (default Zone 1): its day cut is named. */
	zone?: string | null;
}) {
	const cut = dayCutText(zone);
	return (
		<dl
			data-slot="kpi-strip"
			aria-label="Single Story summary"
			className="m-0 grid grid-cols-2 gap-2 lg:grid-cols-4"
		>
			<Tile
				label="Total records"
				value={String(kpis.total)}
				sub="Set Story records in range"
			/>
			<Tile
				label="Active status"
				value={String(kpis.active)}
				sub={`of ${kpis.total} with a status`}
			/>
			<Tile
				label="Magnetic Cycles (MC)"
				value={String(mcCount)}
				sub={crossing === 0 ? `none cross ${cut}` : `${crossing} cross ${cut}`}
			/>
			<Tile
				label="Last record"
				value={kpis.last ? `${kpis.last.time} ET` : '—'}
				sub={kpis.last ? kpis.last.chart : 'no records'}
				title={kpis.last?.ref}
			/>
		</dl>
	);
}
