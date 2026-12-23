import type { ChartId } from '@/config/charts';
import { minuteOf } from '@/lib/prezone-grey';
import { dayLastMinuteOf, type TradingDay, tradingDayOf } from '@/lib/trading-day';

/**
 * Windows of the TSP Log (D58, D59, D60 = operator decisions D-51). Pure; reads only sst records. The executor
 * (`oasus_trade` derive.py) ports THIS file and `broker-orders.ts` one to one; every rule below is DECIDED.
 *
 * Order of records: ascending by the stored clock text to the second, then by sst id. A window is a set of MINUTES
 * (`YYYY-MM-DD HH:MM`, both ends inclusive); membership of a record is by its minute. Clock values are ET as stored
 * (D19); the trading day is `tradingDayOf(timestamp, zone)`, never the sst `date` column. The day end is the last minute of
 * that day in the zone (D-56, `dayLastMinuteOf`): D 16:59 in Zone 1, D 22:59 in Zone 2, D+1 04:59 in Zone 3; "16:59" and
 * "17:00" below are the Zone 1 values. A zone without a configured clock has no trading day, so it has no window.
 *
 * Pass 1, tSP windows (the v0.1.32 machine, never changed by any iSP record). One machine per (chart, trading day).
 * A window opens at the first record whose status holds a `#tSP` token without an eGVA prefix (`#tSP-N`,
 * `#tSP-N #shadowVoid`, legacy `#tSP`, `#tSP #5`) and no dePrio token. ANY record of the same chart and trading day
 * whose status holds a dePrio token (`#dePrio`, `dePrio`; so also `#dePrio #iSP`, `#isoeGVA #dePrio`) closes it,
 * inclusive (`closedBy: 'dePrio'`). Without one it closes at 16:59 of its trading day (`closedBy: 'day-end'`): a window
 * never crosses 17:00. A later non-eGVA holder inside an open window extends it. An `eGVA #tSP-N` record opens
 * nothing and closes nothing. A dePrio with no open window is ignored.
 *
 * Pass 2, iSP windows (D-51 E4, E6), laid around the tSP windows, never overlapping them. One machine per (chart,
 * trading day). A record whose status holds `#iSP` (and no dePrio token) opens a window, unless its minute lies inside
 * a tSP window of the chart (then it opens nothing: anomaly `iSP-in-tSP`). ONLY an iSP dePrio closes an iSP window,
 * inclusive: a status with a dePrio token AND the `#iSP` token (`#dePrio #iSP`) or the legacy token `iSP-cC`
 * (`dePrio #n iSP-cC`). A plain `#dePrio` (or `#isoeGVA #dePrio`) closes the tSP window only and leaves an iSP window
 * open. Without an iSP dePrio the window runs to 16:59 (`closedBy: 'day-end'`). A tSP window that opens while the iSP
 * window is open ends it the minute before (`closedBy: 'tSP'`, anomaly `tSP-in-iSP`); the iSP window does not resume.
 *
 * Window keys: `chart|day|open minute`, an iSP window has the suffix `|iSP`.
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

/** Window kind: `tSP` (a non-eGVA tSP holder until any dePrio) or `iSP` (an Inversion window until an iSP dePrio). */
export type WindowKind = 'tSP' | 'iSP';

export interface TspWindow {
	/** `peth|2026-09-08|2026-09-08 01:41`; an iSP window gets the suffix `|iSP`. */
	readonly key: string;
	readonly kind: WindowKind;
	readonly chart: ChartId;
	readonly day: TradingDay;
	/** First and last minute of the window, `YYYY-MM-DD HH:MM`, both inclusive. */
	readonly open: string;
	readonly close: string;
	/** `tSP`: an iSP window ended the minute before a tSP window opened on the same chart (never for a tSP window). */
	readonly closedBy: 'dePrio' | 'day-end' | 'tSP';
	readonly openId: number;
	/** Null when the window runs to the end of the trading day. */
	readonly closeId: number | null;
	readonly openStatus: string;
	readonly closeStatus: string | null;
}

const TSP_TOKEN = /^#tSP(-\d+)?$/;
const ISP_TOKEN = '#iSP';
const EGVA_TOKENS = new Set(['eGVA', '#eGVA']);
const DEPRIO_TOKENS = new Set(['#dePrio', 'dePrio']);
/** Legacy spelling of the iSP closer: `dePrio #n iSP-cC`. */
const ISP_LEGACY_TOKEN = 'iSP-cC';
const SHADOW_VOID_TOKEN = '#shadowVoid';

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

/** True for an `eGVA #tSP-N` holder record (D-50, operator: an eGVA holder never trades). */
export function isEgvaTspHolder(status: string | null | undefined): boolean {
	const tokens = tokensOf(status);
	return (
		tokens.some((token) => TSP_TOKEN.test(token)) &&
		tokens.some((token) => EGVA_TOKENS.has(token))
	);
}

/** True when the status holds the `#iSP` token (the Inversion marker); `#dePrio #iSP` holds it too. */
export function isIspHolder(status: string | null | undefined): boolean {
	return tokensOf(status).includes(ISP_TOKEN);
}

/** True when the status holds a dePrio token (`#dePrio`, `#dePrio #iSP`, `#isoeGVA #dePrio`). */
export function isDePrio(status: string | null | undefined): boolean {
	return tokensOf(status).some((token) => DEPRIO_TOKENS.has(token));
}

/** True for a dePrio that closes an iSP window: a dePrio token together with `#iSP` (or the legacy `iSP-cC`). */
export function isIspDePrio(status: string | null | undefined): boolean {
	const tokens = tokensOf(status);
	return (
		tokens.some((token) => DEPRIO_TOKENS.has(token)) &&
		(tokens.includes(ISP_TOKEN) || tokens.includes(ISP_LEGACY_TOKEN))
	);
}

/** True when the status holds the `#shadowVoid` token (D-51 E1, E11). */
export function isShadowVoid(status: string | null | undefined): boolean {
	return tokensOf(status).includes(SHADOW_VOID_TOKEN);
}

/** `YYYY-MM-DD HH:MM` of an sst clock, or null when it does not parse. */
export const minuteOfPoint = (point: SstPoint): string | null => minuteOf(point.timestamp);

function tradingDayOfMinute(minute: string, zone?: string | null): TradingDay | null {
	try {
		return tradingDayOf(`${minute.slice(0, 10)}T${minute.slice(11)}:00Z`, zone);
	} catch {
		return null;
	}
}

export interface Dated {
	readonly point: SstPoint;
	readonly minute: string;
	readonly day: TradingDay;
	/** Last minute of `day` in the zone, `YYYY-MM-DD HH:MM`: where a window without a dePrio ends. */
	readonly dayEnd: string;
	readonly sort: string;
}

export function datedOf(points: readonly SstPoint[], zone?: string | null): Dated[] {
	const dated: Dated[] = [];
	for (const point of points) {
		const minute = minuteOfPoint(point);
		const day = minute === null ? null : tradingDayOfMinute(minute, zone);
		const dayEnd = day === null ? null : dayLastMinuteOf(day, zone);
		if (minute === null || day === null || dayEnd === null) continue;
		const sort = point.timestamp.slice(0, 19).replace('T', ' ');
		dated.push({ point, minute, day, dayEnd, sort });
	}
	return dated.sort((a, b) =>
		a.sort === b.sort ? a.point.id - b.point.id : a.sort < b.sort ? -1 : 1,
	);
}

/** A record that did not behave as a plain opener because a window of the other kind was involved (never silent). */
export interface WindowAnomaly {
	/** `iSP-in-tSP`: an `#iSP` record inside a tSP window opened nothing. `tSP-in-iSP`: a tSP window opened inside an iSP window and ended it. */
	readonly kind: 'iSP-in-tSP' | 'tSP-in-iSP';
	readonly chart: ChartId;
	readonly day: TradingDay;
	readonly minute: string;
	readonly id: number;
}

interface OpenWindow {
	readonly kind: WindowKind;
	readonly chart: ChartId;
	readonly day: TradingDay;
	readonly open: Dated;
}

interface Closing {
	readonly by: TspWindow['closedBy'];
	readonly minute: string;
	readonly record: Dated | null;
}

function windowOf(open: OpenWindow, closing: Closing | null): TspWindow {
	const record = closing?.record ?? null;
	return {
		key: `${open.chart}|${open.day}|${open.open.minute}${open.kind === 'iSP' ? '|iSP' : ''}`,
		kind: open.kind,
		chart: open.chart,
		day: open.day,
		open: open.open.minute,
		close: closing ? closing.minute : open.open.dayEnd,
		closedBy: closing ? closing.by : 'day-end',
		openId: open.open.point.id,
		closeId: record ? record.point.id : null,
		openStatus: open.open.point.status ?? '',
		closeStatus: record ? (record.point.status ?? '') : null,
	};
}

const byDayOpenChart = (a: TspWindow, b: TspWindow): number =>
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
				: 1;

/**
 * The non-eGVA tSP windows. Exactly the v0.1.32 state machine (D58): one machine per chart and trading day, any
 * dePrio closes the open window. The iSP records play no part in it, so a tSP window can never be lost or reshaped
 * by an iSP.
 */
function tspWindowsOfDated(dated: readonly Dated[]): TspWindow[] {
	const windows: TspWindow[] = [];
	const open = new Map<string, OpenWindow>();
	for (const entry of dated) {
		const key = `${entry.point.chart}|${entry.day}`;
		const current = open.get(key);
		const status = entry.point.status;
		if (current && isDePrio(status)) {
			windows.push(windowOf(current, { by: 'dePrio', minute: entry.minute, record: entry }));
			open.delete(key);
		} else if (!current && isNonEgvaTspHolder(status) && !isDePrio(status)) {
			open.set(key, { kind: 'tSP', chart: entry.point.chart, day: entry.day, open: entry });
		}
	}
	for (const current of open.values()) windows.push(windowOf(current, null));
	return windows;
}

/** `YYYY-MM-DD HH:MM` one minute before `minute` (UTC arithmetic on the stored clock text, no zone involved). */
function minuteBefore(minute: string): string {
	const date = new Date(`${minute.replace(' ', 'T')}:00Z`);
	date.setUTCMinutes(date.getUTCMinutes() - 1);
	return date.toISOString().slice(0, 16).replace('T', ' ');
}

/**
 * The iSP windows, given the tSP windows. One machine per chart and trading day: an `#iSP` record opens a window
 * unless a tSP window holds its minute (then it is an `iSP-in-tSP` anomaly); the first later dePrio closes it
 * (inclusive, only an iSP dePrio, E6); a tSP window that opens while it is open ends it the minute before (`closedBy: 'tSP'`, one
 * `tSP-in-iSP` anomaly), so the two kinds never overlap and the tSP window is never swallowed. Else it runs to the
 * day end.
 */
function ispWindowsOfDated(
	dated: readonly Dated[],
	tspWindows: readonly TspWindow[],
): { readonly windows: TspWindow[]; readonly anomalies: WindowAnomaly[] } {
	const windows: TspWindow[] = [];
	const anomalies: WindowAnomaly[] = [];
	const tspOf = (chart: ChartId, day: TradingDay) =>
		tspWindows.filter((window) => window.chart === chart && window.day === day);
	interface Active {
		readonly window: OpenWindow;
		/** The first tSP window opening after this iSP window opened, if any. */
		readonly barrier: TspWindow | null;
	}
	const open = new Map<string, Active>();
	const truncate = (key: string, active: Active, barrier: TspWindow) => {
		windows.push(
			windowOf(active.window, {
				by: 'tSP',
				minute: minuteBefore(barrier.open),
				record: null,
			}),
		);
		anomalies.push({
			kind: 'tSP-in-iSP',
			chart: active.window.chart,
			day: active.window.day,
			minute: barrier.open,
			id: barrier.openId,
		});
		open.delete(key);
	};
	for (const entry of dated) {
		const key = `${entry.point.chart}|${entry.day}`;
		let current = open.get(key);
		if (current?.barrier && entry.minute >= current.barrier.open) {
			truncate(key, current, current.barrier);
			current = undefined;
		}
		const status = entry.point.status;
		if (current && isIspDePrio(status)) {
			windows.push(
				windowOf(current.window, { by: 'dePrio', minute: entry.minute, record: entry }),
			);
			open.delete(key);
			continue;
		}
		if (current || isDePrio(status) || !isIspHolder(status)) continue;
		const same = tspOf(entry.point.chart, entry.day);
		if (same.some((window) => window.open <= entry.minute && entry.minute <= window.close)) {
			anomalies.push({
				kind: 'iSP-in-tSP',
				chart: entry.point.chart,
				day: entry.day,
				minute: entry.minute,
				id: entry.point.id,
			});
			continue;
		}
		open.set(key, {
			window: { kind: 'iSP', chart: entry.point.chart, day: entry.day, open: entry },
			barrier: same.find((window) => window.open > entry.minute) ?? null,
		});
	}
	for (const [key, active] of [...open.entries()]) {
		if (active.barrier) truncate(key, active, active.barrier);
		else windows.push(windowOf(active.window, null));
	}
	return { windows, anomalies };
}

/**
 * Every window of the records of ONE zone (default Zone 1; both kinds) and the anomalies, ordered by trading day, open minute, chart. The tSP
 * windows are the ones of v0.1.32, untouched by any iSP record; the iSP windows are laid around them (see
 * `ispWindowsOfDated`).
 */
export function windowsOf(
	points: readonly SstPoint[],
	zone?: string | null,
): {
	readonly windows: TspWindow[];
	readonly anomalies: WindowAnomaly[];
} {
	const dated = datedOf(points, zone);
	const tsp = tspWindowsOfDated(dated);
	const isp = ispWindowsOfDated(dated, tsp);
	return {
		windows: [...tsp, ...isp.windows].sort(byDayOpenChart),
		anomalies: isp.anomalies,
	};
}

/** Every window of the records, both kinds (`windowsOf` without the anomalies). */
export const tspWindowsOf = (points: readonly SstPoint[], zone?: string | null): TspWindow[] =>
	windowsOf(points, zone).windows;
