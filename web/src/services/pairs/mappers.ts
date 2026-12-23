import type { UTCTimestamp } from 'lightweight-charts';
import type { ChartId } from '@/config/charts';
import { toChartTime } from '@/lib/chart-view/time-axis';
import { parseWallClock } from '@/lib/timezone';
import { type TradingDay, tradingDayOf, zoneOf } from '@/lib/trading-day';
import type { QuoteTimezone } from '@/routes';
import type { ResultRow } from '@/schemas/market';
import type { CandleSeriesWire, PairHistoryWire } from '@/schemas/pairs';
import type {
	MarketRow,
	MarketRowFilter,
	PairCandles,
	PairHistory,
	SignalClass,
} from '@/types/pairs';

/**
 * Wire -> domain mappers for result-table rows (pair history, crypto-test). Values stay verbatim;
 * only the derived fields (trading day, zone, signal) are computed, and only through
 * lib/trading-day. A value the mapper cannot read becomes null; the row itself is never dropped.
 */
type Cell = ResultRow[string];

/** /pairs/{pair}/history reads the base *_result tables: New York local time. */
export const PAIR_HISTORY_TIMEZONE: QuoteTimezone = 'newyork';

export function cellText(value: Cell | undefined): string | null {
	if (value === null || value === undefined) return null;
	if (typeof value === 'string') return value === '' ? null : value;
	return String(value);
}

export function cellNumber(value: Cell | undefined): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	if (typeof value !== 'string' || value.trim() === '') return null;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : null;
}

/** Winner (AQ > 0), Eggva (AQ < 0), Ghost (no AQ or 0), as on the current Crypto Test page. */
export function signalOf(aq: number | null): SignalClass {
	if (aq === null || aq === 0) return 'ghost';
	return aq > 0 ? 'winner' : 'eggva';
}

/** Lower-cased key lookup: result rows arrive lower-cased (Postgres), CSV rows mixed-case. */
function lookup(row: ResultRow): (key: string) => Cell | undefined {
	const lowered = new Map(Object.entries(row).map(([key, value]) => [key.toLowerCase(), value]));
	return (key) => lowered.get(key);
}

/**
 * The base pair tables hold System A / B rows without a zone column, so their trading day and Prezone / Postzone are the
 * Zone 1 ones (the default), whatever zone the other pages show. `tz` = the variant zone the row's wall-clock `time` is stored in
 * (base tables: newyork).
 */
export function toMarketRow(row: ResultRow, index: number, tz: QuoteTimezone): MarketRow {
	const get = lookup(row);
	const time = cellText(get('time'));
	const instant = parseWallClock(time, tz);
	const [date = null, clock = null] = time ? time.split(/[ T]/, 2) : [];
	const aqNum = cellNumber(get('aqnum'));
	return {
		id: `${time ?? 'no-time'}#${index}`,
		time,
		date,
		clock,
		tradingDay: instant ? tradingDayOf(instant) : null,
		zone: instant ? zoneOf(instant) : null,
		crossnum: cellText(get('crossnum')),
		mr: cellText(get('mr')),
		mcId: cellText(get('mc_id')),
		entryType: cellText(get('entrytype')),
		exitType: cellText(get('exittype')),
		aqNum,
		aqText: cellText(get('aqnum')),
		aqGtaType: cellText(get('aqgtatype')),
		action: cellText(get('action')),
		route: cellText(get('route')),
		tpPdlNum: cellText(get('tppdlnum')),
		tpPdlTime: cellText(get('tppdltime')),
		signal: signalOf(aqNum),
	};
}

export function toMarketRows(rows: readonly ResultRow[], tz: QuoteTimezone): MarketRow[] {
	return rows.map((row, index) => toMarketRow(row, index, tz));
}

export function toPairHistory(chart: ChartId, body: PairHistoryWire): PairHistory {
	return {
		chart,
		pair: body.pair,
		rows: toMarketRows(body.data, PAIR_HISTORY_TIMEZONE),
		count: body.count,
		fetchedAt: body.timestamp ?? null,
	};
}

const SEARCH_FIELDS = [
	'time',
	'tradingDay',
	'zone',
	'crossnum',
	'mr',
	'mcId',
	'entryType',
	'exitType',
	'aqText',
	'aqGtaType',
	'action',
	'route',
	'tpPdlNum',
	'tpPdlTime',
] as const satisfies readonly (keyof MarketRow)[];

function matchesQuery(row: MarketRow, needle: string): boolean {
	return SEARCH_FIELDS.some((field) => {
		const value = row[field];
		return typeof value === 'string' && value.toLowerCase().includes(needle);
	});
}

function inRange(row: MarketRow, from: TradingDay | null, to: TradingDay | null): boolean {
	if (!from && !to) return true;
	if (!row.tradingDay) return false;
	if (from && row.tradingDay < from) return false;
	if (to && row.tradingDay > to) return false;
	return true;
}

/** Search (case-insensitive substring) plus an inclusive trading-day range. Returns a new array. */
export function filterMarketRows(
	rows: readonly MarketRow[],
	{ q, from, to }: MarketRowFilter,
): MarketRow[] {
	const needle = q.trim().toLowerCase();
	return rows.filter(
		(row) => inRange(row, from, to) && (needle === '' || matchesQuery(row, needle)),
	);
}

/**
 * `/v2/pairs/{chart}/candles` -> domain. Every served bar is kept in order; the ET clock becomes chart
 * time once, here (the schema already checked its format, so the conversion cannot fail).
 */
export function toPairCandles(chart: ChartId, body: CandleSeriesWire): PairCandles {
	return {
		chart,
		tf: body.meta.tf,
		from: body.meta.from,
		to: body.meta.to,
		total: body.meta.total,
		first: body.meta.first,
		last: body.meta.last,
		candles: body.data.map((candle) => ({
			clock: candle.time,
			time: toChartTime(candle.time) as UTCTimestamp,
			open: candle.open,
			high: candle.high,
			low: candle.low,
			close: candle.close,
			volume: candle.volume,
			spread: candle.spread,
		})),
		...(body.meta.zone === undefined ? {} : { zone: body.meta.zone }),
	};
}
