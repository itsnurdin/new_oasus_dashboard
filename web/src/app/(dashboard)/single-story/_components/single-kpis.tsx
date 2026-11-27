import { Tile } from '../../set-story/_components/kpi-strip';
import type { SetStoryKpis } from '../../set-story/_lib/stats';

/**
 * Four left-aligned stat tiles of one chart (D22): records, active status, Magnetic Cycles (MC)
 * with the carry-over note, last record. No icon badges, no filler tile.
 */
export function SingleKpis({
	kpis,
	mcCount,
	carried,
}: {
	kpis: SetStoryKpis;
	mcCount: number;
	/** MCs that started before the range and still own rows in it. */
	carried: number;
}) {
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
				sub={carried === 0 ? 'none carried over' : `${carried} carried over`}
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
