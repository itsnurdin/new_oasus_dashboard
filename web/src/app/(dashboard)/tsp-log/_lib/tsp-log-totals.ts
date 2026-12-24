import { CHART_IDS, type ChartId } from '@/config/charts';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import { centisText, sumCentis } from './pips';
import type { TspLogData, TspLogRow } from './tsp-log-view';
import {
	filterTspRows,
	flatItems,
	groupedItems,
	isFiltered,
	type SortDir,
	type TspFilters,
	type TspGroup,
	type TspItem,
} from './tsp-view';
import type { WindowKind } from './tsp-windows';

/**
 * Filters, day totals, flat / grouped lists and KPIs of the TSP Log (D58, D59, D60). Pure. Split from
 * `tsp-log-view.ts` (the row builder), which re-exports everything here.
 */
export function groupBy<T>(
	items: readonly T[],
	keyOf: (item: T) => string | null,
): Map<string, T[]> {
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

/** The shared TSP filters plus the window Kind filter (`all` = both kinds). */
export interface TspLogFilters extends TspFilters {
	readonly windowKind?: WindowKind | 'all';
}

/** True when any filter, including the window Kind filter, narrows the list. */
export const isLogFiltered = (filters: TspLogFilters): boolean =>
	isFiltered(filters) || (filters.windowKind ?? 'all') !== 'all';

/**
 * Filters the rows (window Kind, pair filter, type filter, search), then gives the pips of a chart-minute to the FIRST
 * row of the minute that is still shown, so the Total pips never loses the pips of a minute whose first row was
 * filtered out (type Entry shows the entry row with the minute's pips). The broker pips follow the same carrier.
 * `rows` must be time ascending, as `data.rows` is.
 */
export function applyTspFilters(rows: readonly TspLogRow[], filters: TspLogFilters): TspLogRow[] {
	const carried = new Set<string>();
	const wanted = filters.windowKind ?? 'all';
	const byKind = wanted === 'all' ? rows : rows.filter((row) => row.windowKind === wanted);
	return filterTspRows(byKind, filters).map((row) => {
		if (row.minuteKey === null) return row;
		const first = !carried.has(row.minuteKey);
		carried.add(row.minuteKey);
		const pips = first ? row.minutePipsCentis : null;
		const broker = row.windowKind === 'iSP' && first ? row.minuteBrokerPipsCentis : null;
		return pips === row.pipsCentis && broker === row.brokerPipsCentis
			? row
			: { ...row, pipsCentis: pips, brokerPipsCentis: broker };
	});
}

/** One trading day of the shown rows: what the end-of-day Total pips row says. */
export interface DayTotal {
	readonly day: TradingDay;
	/** One total per trading day AND window kind: the tSP total is never mixed with iSP pips. */
	readonly windowKind: WindowKind;
	/** "7-8 Sep". */
	readonly label: string;
	readonly windows: number;
	readonly rows: number;
	/** Sum of the Pips column of the day's shown rows, 1/100 pip (iSP: inverted, D75); null when no shown row has pips. */
	readonly pipsCentis: number | null;
	/** Broker pips (iSP only): the inverted pips without the events that never trade; null for a tSP total. */
	readonly brokerPipsCentis: number | null;
	/** Windows of the day that run to the end of the trading day (no dePrio). */
	readonly openAtDayEnd: number;
	/** The charts of the shown rows the sum covers, in chart order. */
	readonly charts: readonly ChartId[];
}

const KIND_ORDER: readonly WindowKind[] = ['tSP', 'iSP'];

/**
 * One total per trading day and window kind that has at least one row, ascending by day, tSP before iSP; the day is named
 * in the zone of the rows (default Zone 1).
 */
export function dayTotalsOf(rows: readonly TspLogRow[], zone?: string | null): DayTotal[] {
	const byDay = groupBy(rows, (row) => `${row.tradingDay}|${row.windowKind}`);
	return [...byDay.entries()]
		.sort(([a], [b]) => {
			const [dayA = '', kindA = ''] = a.split('|');
			const [dayB = '', kindB = ''] = b.split('|');
			return dayA !== dayB
				? dayA < dayB
					? -1
					: 1
				: KIND_ORDER.indexOf(kindA as WindowKind) - KIND_ORDER.indexOf(kindB as WindowKind);
		})
		.map(([, members]) => {
			const first = members[0];
			const day = first?.tradingDay ?? ('' as TradingDay);
			const windowKind = first?.windowKind ?? 'tSP';
			const windows = new Map<string, boolean>();
			for (const member of members) windows.set(member.windowKey, member.windowOpenAtDayEnd);
			return {
				day,
				windowKind,
				label: labelOf(day, zone),
				windows: windows.size,
				rows: members.length,
				pipsCentis: sumCentis(members.map((member) => member.pipsCentis)),
				brokerPipsCentis:
					windowKind === 'iSP'
						? sumCentis(members.map((member) => member.brokerPipsCentis))
						: null,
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

/** Text of the Tag column of a Total row: `Total pips` (tSP) or `Total pips (iSP)`. */
export const totalTitle = (total: DayTotal): string =>
	total.windowKind === 'iSP' ? 'Total pips (iSP)' : 'Total pips';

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
	`${totalTitle(total)} · ${total.label} (${total.day}) · ${centisText(total.pipsCentis)}${
		total.windowKind === 'iSP' ? ` · Broker pips ${centisText(total.brokerPipsCentis)}` : ''
	} · ${chartsText(total)} · sum of the Pips column of the ${plural(total.rows, 'shown row')} of ${plural(total.windows, `${total.windowKind} window`)}, after the pair filter, kind filter and search, times in ET · one count per event (same AQ number and pips in one minute)${
		total.windowKind === 'iSP'
			? ' · iSP pips: an InV close shows the opposite sign of the value read, never mixed with the tSP total · Broker pips = the same without the orders that never trade'
			: ''
	}`;

export type TspLogItem =
	| TspItem<TspLogRow>
	| { readonly type: 'total'; readonly key: string; readonly total: DayTotal };

/** The rows of a list in the order the list shows them (date separators, group headers and totals left out). */
export const logRowsOf = (items: readonly TspLogItem[]): TspLogRow[] =>
	items.flatMap((item) => (item.type === 'row' ? [item.row] : []));

const totalItem = (total: DayTotal): TspLogItem => ({
	type: 'total',
	// The tSP key stays `total|<day>`; the iSP total of the day has its own key.
	key: total.windowKind === 'iSP' ? `total|${total.day}|iSP` : `total|${total.day}`,
	total,
});

/**
 * Flat list: date separators and rows as before, plus one Total pips item per trading day. Ascending, it closes the
 * day's block; descending, it is the first item of the block (the end of the day in time terms). `rows` are in `dir`.
 */
export function flatLogItems(
	rows: readonly TspLogRow[],
	dir: SortDir,
	zone?: string | null,
): TspLogItem[] {
	const totals = groupBy(dayTotalsOf(rows, zone), (total) => total.day);
	const items: TspLogItem[] = [];
	let pending: TspLogItem[] = [];
	let currentDay: TradingDay | null = null;
	// tSP total first, then iSP, in time order; descending, the block reads the other way round.
	const closeDay = (day: TradingDay | null) => {
		const dayTotals = day === null ? [] : (totals.get(day) ?? []);
		for (const total of dir === 'asc' ? dayTotals : [...dayTotals].reverse())
			items.push(totalItem(total));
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
	zone?: string | null,
): TspLogItem[] {
	const totals = dayTotalsOf(rows, zone);
	if (dir === 'desc') totals.reverse();
	return [...groupedItems(groups, collapsed), ...totals.map(totalItem)];
}

/** Pips subtotal of one MC group (its listed tSP rows; the iSP rows have their own figures). */
export const groupPipsCentis = (group: TspGroup<TspLogRow>): number | null =>
	sumCentis(group.rows.filter((row) => row.windowKind === 'tSP').map((row) => row.pipsCentis));

/** iSP subtotal of one MC group: the inverted pips and the broker pips; null when the group holds no iSP row with pips. */
export function groupIspPips(group: TspGroup<TspLogRow>): {
	readonly rows: number;
	readonly pipsCentis: number | null;
	readonly brokerPipsCentis: number | null;
} | null {
	const isp = group.rows.filter((row) => row.windowKind === 'iSP');
	if (isp.length === 0) return null;
	return {
		rows: isp.length,
		pipsCentis: sumCentis(isp.map((row) => row.pipsCentis)),
		brokerPipsCentis: sumCentis(isp.map((row) => row.brokerPipsCentis)),
	};
}

export interface TspLogKpis {
	readonly filtered: boolean;
	/** Rows after the filters, and before them. */
	readonly shown: number;
	readonly total: number;
	/** Distinct tSP windows among the shown rows, and how many of them run to the end of the trading day. */
	readonly windows: number;
	readonly openAtDayEnd: number;
	/** The same for the iSP windows. */
	readonly ispWindows: number;
	/** The range holds at least one iSP window (shown or not): the texts then name both kinds. */
	readonly hasIspWindows: boolean;
	readonly ispOpenAtDayEnd: number;
	/** Sum of the Pips column of the shown tSP rows, 1/100 pip; null when none has pips (iSP pips are never added). */
	readonly totalPipsCentis: number | null;
	/** Sum of the Pips column of the shown iSP rows (inverted, D75) and of their Broker pips; null when none has pips. */
	readonly ispPipsCentis: number | null;
	readonly brokerPipsCentis: number | null;
	/** Shown rows an InV record is joined to (broker order = opposite of the read side). */
	readonly invertedActions: number;
	/** Records that opened no window because a window of the other kind was open. */
	readonly overlapAnomalies: number;
	/** Order records the machine refused because they do not fit their window (InV AO after the dePrio, plain FrA in an iSP). */
	readonly orderAnomalies: number;
	/** Order records (AO / AC) whose side could not be joined to a pipeline row of their minute. */
	readonly unjoinedOrders: number;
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
	const ispWindows = new Map<string, boolean>();
	let last: TspLogRow | null = null;
	for (const row of shown) {
		(row.windowKind === 'iSP' ? ispWindows : windows).set(
			row.windowKey,
			row.windowOpenAtDayEnd,
		);
		if (row.clock !== null && (last === null || last.clock === null || row.clock >= last.clock))
			last = row;
	}
	return {
		filtered,
		shown: shown.length,
		total: data.rows.length,
		windows: windows.size,
		openAtDayEnd: [...windows.values()].filter(Boolean).length,
		ispWindows: ispWindows.size,
		hasIspWindows: data.windows.some((window) => window.kind === 'iSP'),
		ispOpenAtDayEnd: [...ispWindows.values()].filter(Boolean).length,
		totalPipsCentis: sumCentis(
			shown.filter((row) => row.windowKind === 'tSP').map((row) => row.pipsCentis),
		),
		ispPipsCentis: sumCentis(
			shown.filter((row) => row.windowKind === 'iSP').map((row) => row.pipsCentis),
		),
		brokerPipsCentis: sumCentis(shown.map((row) => row.brokerPipsCentis)),
		invertedActions: shown.filter((row) => row.inverted).length,
		overlapAnomalies: data.anomalies.length,
		orderAnomalies: data.orderAnomalies.length,
		unjoinedOrders: data.unjoinedOrders,
		days: new Set(shown.map((row) => row.tradingDay)).size,
		transactionCount: data.transactionCount,
		outsideWindows: data.outsideWindows,
		unparsedClockRows: data.unparsedClockRows,
		last: last ? { time: last.hhmm, chart: last.chart, ref: last.ref } : null,
	};
}
