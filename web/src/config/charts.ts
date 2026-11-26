/**
 * Single source of the six OASUS charts, in the fixed gsheet order peth, pbtc, fxeth, fxbtc,
 * aeth, abtc. The upstream uses three naming schemes; every mapping lives here and nowhere else.
 *
 * - sstPair: `sst.pair` values (FastAPI `api/sst.py` PAIR_ORDER). Note `amarket-*` (no `s`).
 * - historyPair: `/pairs/{pair}/history` keys (FastAPI `services/data_service.py` pair_table_map).
 *   Note `amarkets-*` (with `s`).
 * - pipelineKey: `/pipeline/{pair}` keys (FastAPI `api/pipeline.py` PAIRS).
 */
export type ChartId = 'peth' | 'pbtc' | 'fxeth' | 'fxbtc' | 'aeth' | 'abtc';
export type Venue = 'Polygon' | 'fx' | 'amarkets';
export type Asset = 'ETH' | 'BTC';

export interface ChartDef {
	readonly id: ChartId;
	readonly label: string;
	readonly venue: Venue;
	readonly asset: Asset;
	readonly sstPair: string;
	readonly historyPair: string;
	readonly pipelineKey: ChartId;
}

export const CHARTS: readonly ChartDef[] = [
	{
		id: 'peth',
		label: 'peth',
		venue: 'Polygon',
		asset: 'ETH',
		sstPair: 'poly-ethusd',
		historyPair: 'poly-ethusd',
		pipelineKey: 'peth',
	},
	{
		id: 'pbtc',
		label: 'pbtc',
		venue: 'Polygon',
		asset: 'BTC',
		sstPair: 'poly-btcusd',
		historyPair: 'poly-btcusd',
		pipelineKey: 'pbtc',
	},
	{
		id: 'fxeth',
		label: 'fxeth',
		venue: 'fx',
		asset: 'ETH',
		sstPair: 'fx-ethusd',
		historyPair: 'fx-ethusd',
		pipelineKey: 'fxeth',
	},
	{
		id: 'fxbtc',
		label: 'fxbtc',
		venue: 'fx',
		asset: 'BTC',
		sstPair: 'fx-btcusd',
		historyPair: 'fx-btcusd',
		pipelineKey: 'fxbtc',
	},
	{
		id: 'aeth',
		label: 'aeth',
		venue: 'amarkets',
		asset: 'ETH',
		sstPair: 'amarket-ethusd',
		historyPair: 'amarkets-ethusd',
		pipelineKey: 'aeth',
	},
	{
		id: 'abtc',
		label: 'abtc',
		venue: 'amarkets',
		asset: 'BTC',
		sstPair: 'amarket-btcusd',
		historyPair: 'amarkets-btcusd',
		pipelineKey: 'abtc',
	},
] as const;

export const CHART_IDS: readonly ChartId[] = CHARTS.map((chart) => chart.id);

export function isChartId(value: unknown): value is ChartId {
	return typeof value === 'string' && (CHART_IDS as readonly string[]).includes(value);
}

export function chartById(id: ChartId): ChartDef {
	const chart = CHARTS.find((entry) => entry.id === id);
	if (!chart) throw new Error(`Unknown chart id: ${id}`);
	return chart;
}

/** Chart for an `sst.pair` value; undefined for a pair outside the six (shown raw, never dropped). */
export function chartBySstPair(pair: string): ChartDef | undefined {
	return CHARTS.find((chart) => chart.sstPair === pair.toLowerCase());
}

export function chartByHistoryPair(pair: string): ChartDef | undefined {
	return CHARTS.find((chart) => chart.historyPair === pair.toLowerCase());
}

/** Position in the fixed order; unknown pairs sort last. */
export function chartOrderOfSstPair(pair: string): number {
	const index = CHARTS.findIndex((chart) => chart.sstPair === pair.toLowerCase());
	return index === -1 ? CHARTS.length : index;
}
