import { brokerRuleNoteOf } from '@/lib/pipeline-columns';
import { dayCutText } from '@/lib/trading-day';
import { Tile } from '../../set-story/_components/kpi-strip';
import { centisText } from '../_lib/pips';
import type { TspLogKpis } from '../_lib/tsp-log-view';

const fmt = (value: number) => value.toLocaleString('en-US');

/**
 * Five left-aligned stat tiles (D22): tSP windows (non-eGVA, `#tSP-N` until `#dePrio`), iSP windows (`#iSP` until
 * `#dePrio`, with the inverted actions and the inverted pips), Rows ("N of M" when filtered, with the transactions of
 * the range that lie outside every window), Total pips of the shown tSP rows (iSP pips never added), Last record.
 * Every number follows the filters except the baselines named in the sub-lines (D58). `zone` (default Zone 1) names the clock
 * that ends the trading day.
 */
export function TspKpiStrip({ kpis, zone }: { kpis: TspLogKpis; zone?: string }) {
	const dayEnd = dayCutText(zone);
	const flags = [
		kpis.overlapAnomalies > 0 ? `${fmt(kpis.overlapAnomalies)} overlap anomalies` : '',
		kpis.orderAnomalies > 0 ? `${fmt(kpis.orderAnomalies)} order anomalies` : '',
		kpis.unjoinedOrders > 0 ? `${fmt(kpis.unjoinedOrders)} order records not joined` : '',
	].filter(Boolean);
	const windowsText = kpis.hasIspWindows ? 'tSP/iSP windows' : 'tSP windows';
	return (
		<dl
			data-slot="kpi-strip"
			aria-label="TSP Log summary"
			className="m-0 grid grid-cols-2 gap-2 lg:grid-cols-5"
		>
			<Tile
				label="tSP windows"
				value={fmt(kpis.windows)}
				sub={`${fmt(kpis.openAtDayEnd)} open at day end`}
				wrap
				title={`Non-eGVA #tSP-N holders, from the holder record to its #dePrio (inclusive) or to the end of the trading day (${dayEnd}). An eGVA #tSP-N holder is not listed.`}
			/>
			<Tile
				label="iSP windows"
				value={fmt(kpis.ispWindows)}
				sub={`${fmt(kpis.invertedActions)} inverted actions, iSP pips ${centisText(kpis.ispPipsCentis)}${
					flags.length > 0 ? `, ${flags.join(', ')}` : ''
				}`}
				wrap
				title={`Inversion windows: from a record with #iSP to the first later #dePrio of the chart (inclusive) or the end of the trading day (${dayEnd}). iSP pips: an InV close shows the opposite sign of the value read. Broker pips ${centisText(kpis.brokerPipsCentis)} = the same without the orders that never trade. ${brokerRuleNoteOf(zone)}`}
			/>
			<Tile
				label="Rows"
				value={kpis.filtered ? `${fmt(kpis.shown)} of ${fmt(kpis.total)}` : fmt(kpis.total)}
				sub={`${fmt(kpis.outsideWindows)} of ${fmt(kpis.transactionCount)} transactions outside ${windowsText}${
					kpis.unparsedClockRows > 0
						? `, ${fmt(kpis.unparsedClockRows)} with an unparseable clock`
						: ''
				}`}
				title={`${fmt(kpis.outsideWindows)} transactions of the range lie outside every tSP / iSP window and are not listed${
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
				title="Sum of the Pips column of the tSP rows shown (after the pair filter, type filter and search); the pips of iSP rows are never added, they have their own Total row"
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
