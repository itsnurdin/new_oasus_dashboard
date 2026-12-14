import { CHART_IDS, type ChartId } from '@/config/charts';
import type { PrezoneIndex } from '@/lib/prezone-grey';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import { sliceByMinute } from './minute-slice';
import { centisText, sumCentis, toCentis } from './pips';
import {
	buildTspData,
	filterTspRows,
	flatItems,
	groupedItems,
	type SortDir,
	sortTspRows,
	type TspFilters,
	type TspGroup,
	type TspItem,
	type TspRow,
} from './tsp-view';
import { minuteOfPoint, type SstPoint, type TspWindow, tspWindowsOf } from './tsp-windows';

export { filterTspRows, groupTspRows, sortTspRows } from './tsp-view';

/**
 * View model of the TSP Log (D58): the transaction rows of the six charts that lie inside a non-eGVA tSP
 * window (`tsp-windows.ts`), each with the sst status and the pips of its minute, plus the sst boundary records
 * that have no pipeline row. The ownership view (own / tail, grey, D41, D45) is the one of `buildTspData`; this
 * module only selects, annotates and totals. Pure, uncapped. Clock values are ET, as stored (D19).
 *
 * Pips: the pips of one row = the sum of the pips of the sst records of the SAME chart in the SAME minute, in
 * integers of 1/100 pip, one count per event: records sharing (aq_num, pips) in the minute count once (operator
 * 2026-12-15, "Satu kali per event"). When several pipeline rows share a chart-minute, the first row SHOWN carries the pips and the
 * others show a dash, so the day total never counts a record twice (`applyTspFilters` re-assigns the carrier after
 * the kind filter and the search, so hiding the first row never drops the pips of the minute).
 */
export interface TspLogRow extends TspRow {
	/** `pipeline` = a transaction row of the pipeline; `sst` = built from an sst record that has no pipeline row. */
	readonly origin: 'pipeline' | 'sst';
	/** Trading day of the window, hence of the row's clock (17:00 -> 17:00). */
	readonly tradingDay: TradingDay;
	readonly windowKey: string;
	/** The window runs to the end of the trading day (no dePrio). */
	readonly windowOpenAtDayEnd: boolean;
	/** Verbatim sst statuses of the chart-minute, without `None`; empty when the minute has no status. */
	readonly statuses: readonly string[];
	/** Whole 1/100 pips shown on this row (the minute's when it carries them), null = a dash. */
	readonly pipsCentis: number | null;
	/**
	 * The pips carrier key: `chart|YYYY-MM-DD HH:MM` of a pipeline row, `sst|chart|minute|aq_num|centis` of an sst-built
	 * row (one event); null for an sst-built row without pips. The first shown row of a key carries the pips.
	 */
	readonly minuteKey: string | null;
	/** Whole 1/100 pips of the chart-minute, whichever row of the minute carries them. */
	readonly minutePipsCentis: number | null;
}

export interface TspLogData {
	/** Every listed row, time ascending (chart order, then source position as tie-break). */
	readonly rows: readonly TspLogRow[];
	/** Every window of the range, including the ones with no listed row. */
	readonly windows: readonly TspWindow[];
	/** Every pipeline row listed in the range (transaction or not). */
	readonly pipelineRowCount: number;
	/** Transaction rows of the range (what the TSP Log listed before D58). */
	readonly transactionCount: number;
	/** Transaction rows of the range that lie outside every tSP window (not listed). */
	readonly outsideWindows: number;
	/** Transaction rows whose clock does not parse: they cannot be placed in a window and are listed in neither count. */
	readonly unparsedClockRows: number;
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
const NONE_STATUS = 'none';

const minuteOfRow = (row: TspRow): string | null =>
	row.clock === null ? null : row.clock.slice(0, 16);

function statusesOf(points: readonly SstPoint[]): string[] {
	const seen = new Set<string>();
	for (const point of points) {
		const text = (point.status ?? '').trim();
		if (text !== '' && text.toLowerCase() !== NONE_STATUS) seen.add(text);
	}
	return [...seen];
}

/** `aq_num|centis`: one event of the Set Story inside a chart-minute; a null aq_num is its own value (D58). */
const eventKey = (point: SstPoint, centis: number): string =>
	`${point.aqNum === null ? 'null' : point.aqNum}|${centis}`;

/**
 * The single place that turns the pips of the records of a minute into centis. Operator rule (2026-12-15, "Satu kali
 * per event"): records of one chart-minute that share (aq_num, pips) are one event stored as several rows, so they
 * count once; records without pips never count; null when none has pips.
 */
const minutePips = (points: readonly SstPoint[]): number | null => {
	const seen = new Set<string>();
	const counted: (number | null)[] = [];
	for (const point of points) {
		if (point.pips === null) continue;
		const centis = toCentis(point.pips);
		const key = eventKey(point, centis);
		if (seen.has(key)) continue;
		seen.add(key);
		counted.push(centis);
	}
	return sumCentis(counted);
};

const windowSuffix = (window: TspWindow): string =>
	` · tSP window ${window.open.slice(11)}-${window.close.slice(11)} ET${
		window.closedBy === 'day-end' ? ' (open at day end)' : ''
	}`;

function haystackOf(base: string, statuses: readonly string[], pips: number | null): string {
	return `${base} ${statuses.join(' ')} ${pips === null ? '' : centisText(pips)}`.toLowerCase();
}

function pipelineLogRow(
	row: TspRow,
	window: TspWindow,
	points: readonly SstPoint[],
	carriesPips: boolean,
): TspLogRow {
	const statuses = statusesOf(points);
	const minute = minutePips(points);
	const pips = carriesPips ? minute : null;
	return {
		...row,
		origin: 'pipeline',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		pipsCentis: pips,
		minuteKey: `${row.chart}|${minuteOfRow(row) ?? ''}`,
		minutePipsCentis: minute,
		ref: `${row.ref}${windowSuffix(window)}`,
		// The search finds the minute's pips on every row of the minute (the carrier is chosen after the filter).
		haystack: haystackOf(row.haystack, statuses, minute),
	};
}

function sstLogRow(
	point: SstPoint,
	minute: string,
	window: TspWindow,
	carriesPips: boolean,
): TspLogRow {
	const match = CLOCK.exec(point.timestamp.trim());
	const date = match ? match[1] : '';
	const hhmm = match ? `${match[2]}:${match[3]}` : point.timestamp;
	const time = match ? `${date} ${hhmm}:${match[4] ?? '00'}` : point.timestamp;
	const action = point.storyAction ?? '';
	const statuses = statusesOf([point]);
	const event = point.pips === null ? null : toCentis(point.pips);
	const pips = carriesPips ? event : null;
	const source: PipelineRow = { id: `sst#${point.id}`, cells: { time, action } };
	return {
		id: source.id,
		chart: point.chart,
		source,
		time,
		hhmm,
		date,
		clock: match ? time : null,
		kind: '',
		grey: false,
		mcId: '',
		mcStart: null,
		mcEnd: null,
		mcClosure: null,
		mcGaps: [],
		mcGapNote: null,
		action,
		entry: '',
		exit: '',
		ref: `${point.chart} · ${labelOf(window.day)} · ${date} ${hhmm} ET · sst record #${point.id}${windowSuffix(window)}`,
		// After every pipeline row of the chart; the sst id keeps two records of one minute apart.
		position: 1_000_000 + point.id,
		haystack: haystackOf(`${point.chart} ${action} sst record`, statuses, event),
		origin: 'sst',
		tradingDay: window.day,
		windowKey: window.key,
		windowOpenAtDayEnd: window.closedBy === 'day-end',
		statuses,
		pipsCentis: pips,
		// Records of one event (same chart-minute, aq_num and pips) share a key: the first shown row carries the pips.
		minuteKey: event === null ? null : `sst|${point.chart}|${minute}|${eventKey(point, event)}`,
		minutePipsCentis: event,
	};
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string | null): Map<string, T[]> {
	const map = new Map<string, T[]>();
	for (const item of items) {
		const key = keyOf(item);
		if (key === null) continue;
		const bucket = map.get(key);
		if (bucket) bucket.push(item);
		else map.set(key, [item]);
	}
	return map;
}

interface MinutePoint {
	readonly point: SstPoint;
	readonly minute: string;
}

/** Per-chart lookups, built once: rows and sst records sorted by minute so a window is a binary-search slice. */
interface LogIndex {
	readonly pointsByMinute: Map<string, SstPoint[]>;
	readonly pointsByChart: Map<string, MinutePoint[]>;
	readonly rowsByChart: Map<string, TspRow[]>;
}

function indexOf(rows: readonly TspRow[], sst: readonly SstPoint[]): LogIndex {
	const dated: MinutePoint[] = [];
	for (const point of sst) {
		const minute = minuteOfPoint(point);
		if (minute !== null) dated.push({ point, minute });
	}
	dated.sort((a, b) =>
		a.minute === b.minute ? a.point.id - b.point.id : a.minute < b.minute ? -1 : 1,
	);
	const pointsByMinute = new Map<string, SstPoint[]>();
	for (const { point, minute } of dated) {
		const key = `${point.chart}|${minute}`;
		const bucket = pointsByMinute.get(key);
		if (bucket) bucket.push(point);
		else pointsByMinute.set(key, [point]);
	}
	return {
		pointsByMinute,
		pointsByChart: groupBy(dated, (entry) => entry.point.chart),
		// `rows` are time ascending, so each chart bucket is sorted by clock, hence by minute.
		rowsByChart: groupBy(rows, (row) => (row.clock === null ? null : row.chart)),
	};
}

/** What the windows already listed: a row or an sst record is listed once, in the first window that holds it. */
interface Claimed {
	readonly rows: Set<string>;
	readonly points: Set<number>;
	/** Event keys (`chart|minute|aq_num|pips`) whose pips an sst-built row already carries. */
	readonly events: Set<string>;
}

/** The listed rows of one window: its pipeline rows, then the sst-only rows of minutes without a pipeline row. */
function rowsOfWindow(window: TspWindow, index: LogIndex, claimed: Claimed): TspLogRow[] {
	const inRange = sliceByMinute(
		index.rowsByChart.get(window.chart) ?? [],
		(row) => minuteOfRow(row) ?? '',
		window.open,
		window.close,
	);
	const minutesWithRow = new Set(inRange.map((row) => minuteOfRow(row) ?? ''));
	const out: TspLogRow[] = [];
	const carried = new Set<string>();
	for (const row of inRange) {
		const key = `${row.chart}|${row.id}`;
		if (claimed.rows.has(key)) continue;
		claimed.rows.add(key);
		const minute = minuteOfRow(row) ?? '';
		const points = index.pointsByMinute.get(`${window.chart}|${minute}`) ?? [];
		out.push(pipelineLogRow(row, window, points, !carried.has(minute)));
		carried.add(minute);
	}
	const points = sliceByMinute(
		index.pointsByChart.get(window.chart) ?? [],
		(entry) => entry.minute,
		window.open,
		window.close,
	);
	for (const { point, minute } of points) {
		if (minutesWithRow.has(minute) || claimed.points.has(point.id)) continue;
		// Nothing hidden: a boundary record, or a record with pips, at a minute without a pipeline row is a row too.
		const boundary = point.id === window.openId || point.id === window.closeId;
		if (!boundary && point.pips === null) continue;
		claimed.points.add(point.id);
		const key =
			point.pips === null
				? null
				: `${point.chart}|${minute}|${eventKey(point, toCentis(point.pips))}`;
		const carries = key === null || !claimed.events.has(key);
		if (key !== null) claimed.events.add(key);
		out.push(sstLogRow(point, minute, window, carries));
	}
	return out;
}

export function buildTspLogData(
	byChart: Readonly<Record<ChartId, readonly PipelineRow[]>>,
	prezone: PrezoneIndex,
	range: { readonly from: TradingDay; readonly to: TradingDay },
	sst: readonly SstPoint[],
): TspLogData {
	// D41: the carry rows stay hidden (the stored ownership of the TSP Log is unchanged).
	const base = buildTspData(byChart, prezone, range);
	const windows = tspWindowsOf(sst).filter(
		(window) => window.day >= range.from && window.day <= range.to,
	);
	const index = indexOf(base.rows, sst);
	const claimed: Claimed = { rows: new Set(), points: new Set(), events: new Set() };
	const rows = windows.flatMap((window) => rowsOfWindow(window, index, claimed));
	const unparsedClockRows = base.rows.filter((row) => row.clock === null).length;
	return {
		rows: sortTspRows(rows, 'asc'),
		windows,
		pipelineRowCount: base.pipelineRowCount,
		transactionCount: base.rows.length,
		outsideWindows: base.rows.length - unparsedClockRows - claimed.rows.size,
		unparsedClockRows,
	};
}

/**
 * Filters the rows (pair filter, kind filter, search), then gives the pips of a chart-minute to the FIRST row of
 * the minute that is still shown, so the Total pips never loses the pips of a minute whose first row was filtered
 * out (kind Entry shows the entry row with the minute's pips). `rows` must be time ascending, as `data.rows` is.
 */
export function applyTspFilters(rows: readonly TspLogRow[], filters: TspFilters): TspLogRow[] {
	const carried = new Set<string>();
	return filterTspRows(rows, filters).map((row) => {
		if (row.minuteKey === null) return row;
		const first = !carried.has(row.minuteKey);
		carried.add(row.minuteKey);
		const pips = first ? row.minutePipsCentis : null;
		return pips === row.pipsCentis ? row : { ...row, pipsCentis: pips };
	});
}

/** One trading day of the shown rows: what the end-of-day Total pips row says. */
export interface DayTotal {
	readonly day: TradingDay;
	/** "7-8 Sep". */
	readonly label: string;
	readonly windows: number;
	readonly rows: number;
	/** Sum of the Pips column of the day's shown rows, 1/100 pip; null when no shown row has pips. */
	readonly pipsCentis: number | null;
	/** Windows of the day that run to the end of the trading day (no dePrio). */
	readonly openAtDayEnd: number;
	/** The charts of the shown rows the sum covers, in chart order. */
	readonly charts: readonly ChartId[];
}

/** One total per trading day that has at least one row, ascending by day. A day without rows has none. */
export function dayTotalsOf(rows: readonly TspLogRow[]): DayTotal[] {
	const byDay = groupBy(rows, (row) => row.tradingDay);
	return [...byDay.entries()]
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([day, members]) => {
			const windows = new Map<string, boolean>();
			for (const member of members) windows.set(member.windowKey, member.windowOpenAtDayEnd);
			return {
				day,
				label: labelOf(day),
				windows: windows.size,
				rows: members.length,
				pipsCentis: sumCentis(members.map((member) => member.pipsCentis)),
				openAtDayEnd: [...windows.values()].filter(Boolean).length,
				charts: CHART_IDS.filter((chart) =>
					members.some((member) => member.chart === chart),
				),
			};
		});
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "1 window, 2 rows" */
export const totalCounts = (total: DayTotal): string =>
	`${plural(total.windows, 'window')}, ${plural(total.rows, 'row')}`;

/** "all six charts" or "charts: peth, fxeth": which charts a total covers. */
export const chartsText = (total: DayTotal): string =>
	total.charts.length === CHART_IDS.length
		? 'all six charts'
		: `charts: ${total.charts.join(', ')}`;

/**
 * Title and aria-label of a Total pips row; it names what the number is the sum of: the charts, the day, the shown
 * rows, and that split rows of one event count once (D58, operator 2026-12-15).
 */
export const totalRef = (total: DayTotal): string =>
	`Total pips · ${total.label} (${total.day}) · ${centisText(total.pipsCentis)} · ${chartsText(total)} · sum of the Pips column of the ${plural(total.rows, 'shown row')} of ${plural(total.windows, 'tSP window')}, after the pair filter, kind filter and search, times in ET · one count per event (same AQ number and pips in one minute)`;

export type TspLogItem =
	| TspItem<TspLogRow>
	| { readonly type: 'total'; readonly key: string; readonly total: DayTotal };

const totalItem = (total: DayTotal): TspLogItem => ({
	type: 'total',
	key: `total|${total.day}`,
	total,
});

/**
 * Flat list: date separators and rows as before, plus one Total pips item per trading day. Ascending, it closes the
 * day's block; descending, it is the first item of the block (the end of the day in time terms). `rows` are in `dir`.
 */
export function flatLogItems(rows: readonly TspLogRow[], dir: SortDir): TspLogItem[] {
	const totals = new Map(dayTotalsOf(rows).map((total) => [total.day, total]));
	const items: TspLogItem[] = [];
	let pending: TspLogItem[] = [];
	let currentDay: TradingDay | null = null;
	const closeDay = (day: TradingDay | null) => {
		const total = day === null ? undefined : totals.get(day);
		if (total) items.push(totalItem(total));
	};
	for (const item of flatItems(rows)) {
		if (item.type === 'sep') {
			pending = [item];
			continue;
		}
		if (item.type === 'row') {
			const day = item.row.tradingDay;
			if (day !== currentDay) {
				if (dir === 'asc') closeDay(currentDay);
				else closeDay(day);
				currentDay = day;
			}
			items.push(...pending);
			pending = [];
		}
		items.push(item);
	}
	if (dir === 'asc') closeDay(currentDay);
	return items;
}

/** Grouped (MC) list: the groups as before, then the same per-day totals in day order (`dir`), always visible. */
export function groupedLogItems(
	groups: readonly TspGroup<TspLogRow>[],
	collapsed: ReadonlySet<string>,
	rows: readonly TspLogRow[],
	dir: SortDir,
): TspLogItem[] {
	const totals = dayTotalsOf(rows);
	if (dir === 'desc') totals.reverse();
	return [...groupedItems(groups, collapsed), ...totals.map(totalItem)];
}

/** Pips subtotal of one MC group (its listed rows). */
export const groupPipsCentis = (group: TspGroup<TspLogRow>): number | null =>
	sumCentis(group.rows.map((row) => row.pipsCentis));

export interface TspLogKpis {
	readonly filtered: boolean;
	/** Rows after the filters, and before them. */
	readonly shown: number;
	readonly total: number;
	/** Distinct windows among the shown rows, and how many of them run to the end of the trading day. */
	readonly windows: number;
	readonly openAtDayEnd: number;
	/** Sum of the Pips column of the shown rows, 1/100 pip; null when none has pips. */
	readonly totalPipsCentis: number | null;
	/** Trading days that have a Total pips row. */
	readonly days: number;
	/** Transactions of the range, and how many lie outside every tSP window (not listed). */
	readonly transactionCount: number;
	readonly outsideWindows: number;
	/** Transactions whose clock does not parse (in no window, not counted as outside). */
	readonly unparsedClockRows: number;
	readonly last: { readonly time: string; readonly chart: ChartId; readonly ref: string } | null;
}

export function tspLogKpis(
	data: TspLogData,
	shown: readonly TspLogRow[],
	filtered: boolean,
): TspLogKpis {
	const windows = new Map<string, boolean>();
	let last: TspLogRow | null = null;
	for (const row of shown) {
		windows.set(row.windowKey, row.windowOpenAtDayEnd);
		if (row.clock !== null && (last === null || last.clock === null || row.clock >= last.clock))
			last = row;
	}
	return {
		filtered,
		shown: shown.length,
		total: data.rows.length,
		windows: windows.size,
		openAtDayEnd: [...windows.values()].filter(Boolean).length,
		totalPipsCentis: sumCentis(shown.map((row) => row.pipsCentis)),
		days: new Set(shown.map((row) => row.tradingDay)).size,
		transactionCount: data.transactionCount,
		outsideWindows: data.outsideWindows,
		unparsedClockRows: data.unparsedClockRows,
		last: last ? { time: last.hhmm, chart: last.chart, ref: last.ref } : null,
	};
}
