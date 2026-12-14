import { Tile } from '../../set-story/_components/kpi-strip';
import { centisText } from '../_lib/pips';
import type { TspLogKpis } from '../_lib/tsp-log-view';

const fmt = (value: number) => value.toLocaleString('en-US');

/**
 * Four left-aligned stat tiles (D22): tSP windows (non-eGVA, `#tSP-N` until `#dePrio`), Rows ("N of M" when
 * filtered, with the transactions of the range that lie outside every window), Total pips of the shown rows,
 * Last record. Every number follows the filters except the baselines named in the sub-lines (D58).
 */
export function TspKpiStrip({ kpis }: { kpis: TspLogKpis }) {
	return (
		<dl
			data-slot="kpi-strip"
			aria-label="TSP Log summary"
			className="m-0 grid grid-cols-2 gap-2 lg:grid-cols-4"
		>
			<Tile
				label="tSP windows"
				value={fmt(kpis.windows)}
				sub={`${fmt(kpis.openAtDayEnd)} open at day end`}
				wrap
				title="Non-eGVA #tSP-N holders, from the holder record to its #dePrio (inclusive) or to the end of the trading day (17:00 ET). An eGVA #tSP-N holder is not listed."
			/>
			<Tile
				label="Rows"
				value={kpis.filtered ? `${fmt(kpis.shown)} of ${fmt(kpis.total)}` : fmt(kpis.total)}
				sub={`${fmt(kpis.outsideWindows)} of ${fmt(kpis.transactionCount)} transactions outside tSP windows${
					kpis.unparsedClockRows > 0
						? `, ${fmt(kpis.unparsedClockRows)} with an unparseable clock`
						: ''
				}`}
				title={`${fmt(kpis.outsideWindows)} transactions of the range lie outside every non-eGVA tSP window and are not listed${
					kpis.unparsedClockRows > 0
						? `; ${fmt(kpis.unparsedClockRows)} more have a clock that does not parse and cannot be placed in a window`
						: ''
				}`}
				wrap
			/>
			<Tile
				label="Total pips"
				value={centisText(kpis.totalPipsCentis)}
				sub={`${fmt(kpis.days)} ${kpis.days === 1 ? 'trading day' : 'trading days'}, shown rows`}
				wrap
				title="Sum of the Pips column of the rows shown (after the pair filter, kind filter and search)"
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
