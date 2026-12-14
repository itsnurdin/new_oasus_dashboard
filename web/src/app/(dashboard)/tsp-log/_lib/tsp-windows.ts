import type { ChartId } from '@/config/charts';
import { minuteOf } from '@/lib/prezone-grey';
import { type TradingDay, tradingDayOf } from '@/lib/trading-day';

/**
 * tSP windows of the TSP Log (D58). Pure; reads only sst records.
 *
 * A window of one chart opens at the first record whose status holds a `#tSP` token without an eGVA prefix
 * (`#tSP-N`, `#tSP-N #shadowVoid`, legacy `#tSP`, `#tSP #5`) and closes, inclusive, at the first later record of the
 * SAME chart and the SAME trading day whose status holds `#dePrio`. Without a dePrio it closes at the end of its
 * trading day (16:59, `closedBy: 'day-end'`): a window never crosses 17:00. A later non-eGVA holder record inside an
 * open window extends the same window. An `eGVA #tSP-N` holder opens nothing. Clock values are ET as stored (D19);
 * the trading day is `tradingDayOf(timestamp)`, never the sst `date` column (that column is the calendar date of
 * the clock in the VM table).
 */
export interface SstPoint {
	readonly id: number;
	readonly chart: ChartId;
	/** sst `timestamp`, e.g. `2026-09-08T02:55:00+00:00`; the clock part is used as-is. */
	readonly timestamp: string;
	readonly status: string | null;
	readonly pips: number | null;
	/** sst `aq_num`; with `pips` it identifies one event (the Total pips counts it once per chart-minute, D58). */
	readonly aqNum: number | null;
	readonly storyAction: string | null;
}

export interface TspWindow {
	/** `peth|2026-09-08|2026-09-08 01:41`. */
	readonly key: string;
	readonly chart: ChartId;
	readonly day: TradingDay;
	/** First and last minute of the window, `YYYY-MM-DD HH:MM`, both inclusive. */
	readonly open: string;
	readonly close: string;
	readonly closedBy: 'dePrio' | 'day-end';
	readonly openId: number;
	/** Null when the window runs to the end of the trading day. */
	readonly closeId: number | null;
	readonly openStatus: string;
	readonly closeStatus: string | null;
}

const TSP_TOKEN = /^#tSP(-\d+)?$/;
const EGVA_TOKENS = new Set(['eGVA', '#eGVA']);
const DEPRIO_TOKENS = new Set(['#dePrio', 'dePrio']);
/** Last minute of a trading day D: the window is [D-1 17:00, D 17:00). */
const DAY_END_MINUTE = '16:59';

const tokensOf = (status: string | null | undefined): string[] =>
	(status ?? '').trim().split(/\s+/).filter(Boolean);

/** True for a `#tSP` holder that is not an eGVA holder. */
export function isNonEgvaTspHolder(status: string | null | undefined): boolean {
	const tokens = tokensOf(status);
	return (
		tokens.some((token) => TSP_TOKEN.test(token)) &&
		!tokens.some((token) => EGVA_TOKENS.has(token))
	);
}

/** True when the status holds a dePrio token (`#dePrio`, `#dePrio #iSP`, `#isoeGVA #dePrio`). */
export function isDePrio(status: string | null | undefined): boolean {
	return tokensOf(status).some((token) => DEPRIO_TOKENS.has(token));
}

/** `YYYY-MM-DD HH:MM` of an sst clock, or null when it does not parse. */
export const minuteOfPoint = (point: SstPoint): string | null => minuteOf(point.timestamp);

function tradingDayOfMinute(minute: string): TradingDay | null {
	try {
		return tradingDayOf(`${minute.slice(0, 10)}T${minute.slice(11)}:00Z`);
	} catch {
		return null;
	}
}

interface Dated {
	readonly point: SstPoint;
	readonly minute: string;
	readonly day: TradingDay;
	readonly sort: string;
}

function datedOf(points: readonly SstPoint[]): Dated[] {
	const dated: Dated[] = [];
	for (const point of points) {
		const minute = minuteOfPoint(point);
		const day = minute === null ? null : tradingDayOfMinute(minute);
		if (minute === null || day === null) continue;
		dated.push({ point, minute, day, sort: point.timestamp.slice(0, 19).replace('T', ' ') });
	}
	return dated.sort((a, b) =>
		a.sort === b.sort ? a.point.id - b.point.id : a.sort < b.sort ? -1 : 1,
	);
}

interface OpenWindow {
	readonly chart: ChartId;
	readonly day: TradingDay;
	readonly open: Dated;
}

function windowOf(open: OpenWindow, close: Dated | null): TspWindow {
	return {
		key: `${open.chart}|${open.day}|${open.open.minute}`,
		chart: open.chart,
		day: open.day,
		open: open.open.minute,
		close: close ? close.minute : `${open.day} ${DAY_END_MINUTE}`,
		closedBy: close ? 'dePrio' : 'day-end',
		openId: open.open.point.id,
		closeId: close ? close.point.id : null,
		openStatus: open.open.point.status ?? '',
		closeStatus: close ? (close.point.status ?? '') : null,
	};
}

/** Every non-eGVA tSP window of the records, ordered by trading day, open minute, chart. */
export function tspWindowsOf(points: readonly SstPoint[]): TspWindow[] {
	const windows: TspWindow[] = [];
	const open = new Map<string, OpenWindow>();
	for (const entry of datedOf(points)) {
		const key = `${entry.point.chart}|${entry.day}`;
		const current = open.get(key);
		if (current && isDePrio(entry.point.status)) {
			windows.push(windowOf(current, entry));
			open.delete(key);
		} else if (
			!current &&
			isNonEgvaTspHolder(entry.point.status) &&
			!isDePrio(entry.point.status)
		) {
			open.set(key, { chart: entry.point.chart, day: entry.day, open: entry });
		}
	}
	for (const current of open.values()) windows.push(windowOf(current, null));
	return windows.sort((a, b) =>
		a.day !== b.day
			? a.day < b.day
				? -1
				: 1
			: a.open !== b.open
				? a.open < b.open
					? -1
					: 1
				: a.chart < b.chart
					? -1
					: 1,
	);
}
