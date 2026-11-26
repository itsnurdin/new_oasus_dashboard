import type { ChartId } from '@/config/charts';
import { type TradingDay, tradingDayOf, zoneOf } from '@/lib/trading-day';
import type { ResultRow } from '@/schemas/market';
import type { PairHistoryWire } from './schema';
import type { MarketRow, MarketRowFilter, PairHistory, SignalClass } from './types';

/**
 * Wire -> domain mappers for result-table rows (pair history, crypto-test). Values stay verbatim;
 * only the derived fields (trading day, zone, signal) are computed, and only through
 * lib/trading-day. A value the mapper cannot read becomes null; the row itself is never dropped.
 */
type Cell = ResultRow[string];

const WIRE_TIME =
	/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/;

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

/** Naive "YYYY-MM-DD HH:MM[:SS]" wire time, read as UTC; an explicit offset is honoured. */
export function parseWireTime(value: string | null): Date | null {
	if (!value) return null;
	const match = WIRE_TIME.exec(value.trim());
	if (!match) return null;
	const date = new Date(`${match[1]}T${match[2]}${match[3] ?? 'Z'}`);
	return Number.isNaN(date.getTime()) ? null : date;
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

export function toMarketRow(row: ResultRow, index: number): MarketRow {
	const get = lookup(row);
	const time = cellText(get('time'));
	const instant = parseWireTime(time);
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

export function toMarketRows(rows: readonly ResultRow[]): MarketRow[] {
	return rows.map((row, index) => toMarketRow(row, index));
}

export function toPairHistory(chart: ChartId, body: PairHistoryWire): PairHistory {
	return {
		chart,
		pair: body.pair,
		rows: toMarketRows(body.data),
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
