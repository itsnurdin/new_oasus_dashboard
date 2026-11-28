import { Tile } from '../../set-story/_components/kpi-strip';
import type { TspKpis } from '../_lib/tsp-view';

const fmt = (value: number) => value.toLocaleString('en-US');

/**
 * Four left-aligned stat tiles (D22): Total transactions ("N of M" when filtered), Entry / Exit,
 * Magnetic Cycles, Last record. The sub-label of the first tile compares listed transactions with
 * ALL pipeline rows of the range, independent of the filters (council 16).
 */
export function TspKpiStrip({ kpis }: { kpis: TspKpis }) {
	const { listed, pipeline, unlisted } = kpis.listedOfPipeline;
	return (
		<dl
			data-slot="kpi-strip"
			aria-label="Single Story summary"
			className="m-0 grid grid-cols-2 gap-2 lg:grid-cols-4"
		>
			<Tile
				label="Total transactions"
				value={kpis.filtered ? `${fmt(kpis.shown)} of ${fmt(kpis.total)}` : fmt(kpis.total)}
				sub={`${fmt(listed)} of ${fmt(pipeline)} pipeline rows`}
				title={`${fmt(unlisted)} pipeline rows without entry, exit or action are not listed`}
			/>
			<Tile
				label="Entry / Exit"
				value={`${fmt(kpis.entry)} / ${fmt(kpis.exit)}`}
				sub="rows with an entry / an exit type"
			/>
			<Tile
				label="Magnetic Cycles"
				value={fmt(kpis.mcCount)}
				sub={`${fmt(kpis.grey)} rows not in Prezone yet`}
				title={kpis.noMcId > 0 ? `${fmt(kpis.noMcId)} rows have no MC id` : undefined}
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
