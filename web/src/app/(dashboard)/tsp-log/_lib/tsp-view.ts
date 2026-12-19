import { CHART_IDS, type ChartId } from '@/config/charts';
import type { DataGap } from '@/lib/data-gaps';
import type { McClosure } from '@/lib/mc-closure';
import type { RowKind } from '@/lib/mc-ownership';
import type { PrezoneIndex } from '@/lib/prezone-grey';
import type { TradingDay } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import { dateSeparatorLabel } from '../../set-story/_lib/view-model';
import { buildPipelineView, type PipelineInput } from '../../single-story/_lib/pipeline-view';

/**
 * View model of the TSP Log: the transaction rows (action, EntryType or ExitType set) of all six
 * charts in a trading-day range. MC ownership (own / tail) and the "not in Prezone yet"
 * grey come from the Single Story pipeline view, so both pages agree. Pure and uncapped: every
 * transaction row of the range is one row here; nothing is merged, dropped or limited. Clock
 * values are ET, as stored (D19).
 *
 * D41: a transaction row is listed on its owner day only, never again as `carry` on the later day (the rows move,
 * none disappears); the whole range is unchanged. `options.carry = 'list'` keeps the old listing (the Chart page).
 */
export type KindFilter = 'all' | 'entry' | 'exit' | 'action';
export type SortDir = 'asc' | 'desc';

export interface TspRow {
	/** Stable key: the pipeline row id (`peth#12`). */
	readonly id: string;
	readonly chart: ChartId;
	readonly source: PipelineRow;
	/** Clock text exactly as stored. */
	readonly time: string;
	/** "HH:MM" of the clock, or the raw text when it does not parse. */
	readonly hhmm: string;
	/** ET calendar date "YYYY-MM-DD", '' when the clock does not parse. */
	readonly date: string;
	/** Sortable "YYYY-MM-DD HH:MM:SS", null when the clock does not parse (listed last). */
	readonly clock: string | null;
	readonly kind: RowKind;
	readonly grey: boolean;
	readonly mcId: string;
	readonly mcStart: string | null;
	readonly mcEnd: string | null;
	/** Rule S (D36): no MCEND row, but a later MC of the chart follows; display only. */
	readonly mcClosure: McClosure | null;
	/** D39: documented candle holes the MC spans and the pill note; display only. */
	readonly mcGaps: readonly DataGap[];
	readonly mcGapNote: string | null;
	readonly action: string;
	readonly entry: string;
	readonly exit: string;
	/** `peth · 1-2 Sep · 2026-09-01 15:27 ET`: title, aria-label and data-ref of the row. */
	readonly ref: string;
	/** Position in the chart's time-sorted view (tie-break). */
	readonly position: number;
	/** Lower-case text the search looks at: chart, every cell. */
	readonly haystack: string;
}

export interface TspData {
	/** Every transaction row of the range, time ascending, chart order as tie-break. */
	readonly rows: readonly TspRow[];
	/** Every pipeline row listed in the range (transaction or not): the honest baseline. */
	readonly pipelineRowCount: number;
}

const CLOCK = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
const CHART_ORDER = new Map<ChartId, number>(CHART_IDS.map((id, index) => [id, index]));

function inputOf(row: PipelineRow): PipelineInput {
	return {
		time: row.cells.time ?? '',
		mcId: row.cells.MC_id ?? '',
		mr: row.cells.MR ?? '',
		action: row.cells.action ?? '',
		entryType: row.cells.EntryType ?? '',
		exitType: row.cells.ExitType ?? '',
		tpPdLtime: row.cells.TpPdLtime ?? '',
	};
}

const isTransaction = (input: PipelineInput) =>
	input.action !== '' || input.entryType !== '' || input.exitType !== '';

export interface TspDataOptions {
	/** `hide` (default, D41) or `list`: see `buildPipelineView`. */
	readonly carry?: 'hide' | 'list';
	/** Zone of the rows (default Zone 1): the Prezone clock of the grey rule. Passed on to `buildPipelineView`. */
	readonly zone?: string | null;
}

export function buildTspData(
	byChart: Readonly<Record<ChartId, readonly PipelineRow[]>>,
	prezone: PrezoneIndex,
	range: { readonly from: TradingDay; readonly to: TradingDay },
	options: TspDataOptions = {},
): TspData {
	const rows: TspRow[] = [];
	let pipelineRowCount = 0;
	for (const chart of CHART_IDS) {
		// The TSP Log keeps the stored ownership: Single Story's same-minute adoption (D35) never reaches it.
		const viewOptions = { adopt: false, carry: options.carry, zone: options.zone };
		const view = buildPipelineView(
			chart,
			byChart[chart] ?? [],
			inputOf,
			prezone,
			range,
			viewOptions,
		);
		pipelineRowCount += view.length;
		for (const entry of view) {
			if (!isTransaction(entry.input)) continue;
			const match = CLOCK.exec(entry.input.time.trim());
			rows.push({
				id: entry.row.id,
				chart,
				source: entry.row,
				time: entry.input.time,
				hhmm: match ? `${match[2]}:${match[3]}` : entry.input.time,
				date: match ? match[1] : '',
				clock: match ? `${match[1]} ${match[2]}:${match[3]}:${match[4] ?? '00'}` : null,
				kind: entry.kind,
				grey: entry.grey,
				mcId: entry.mcId,
				mcStart: entry.mcStart,
				mcEnd: entry.mcEnd,
				mcClosure: entry.mcClosure,
				mcGaps: entry.mcGaps,
				mcGapNote: entry.mcGapNote,
				action: entry.input.action,
				entry: entry.input.entryType,
				exit: entry.input.exitType,
				ref: entry.ref,
				position: entry.index,
				haystack: `${chart} ${Object.values(entry.row.cells).join(' ')}`.toLowerCase(),
			});
		}
	}
	return { rows: sortTspRows(rows, 'asc'), pipelineRowCount };
}

export interface TspFilters {
	readonly kind: KindFilter;
	readonly q: string;
	/** Charts hidden by the shared pair filter. */
	readonly hidden: readonly ChartId[];
}

export function isFiltered(filters: TspFilters): boolean {
	return filters.kind !== 'all' || filters.q.trim() !== '' || filters.hidden.length > 0;
}

export function filterTspRows<T extends TspRow>(rows: readonly T[], filters: TspFilters): T[] {
	const needle = filters.q.trim().toLowerCase();
	return rows.filter((row) => {
		if (filters.hidden.includes(row.chart)) return false;
		if (filters.kind === 'entry' && row.entry === '') return false;
		if (filters.kind === 'exit' && row.exit === '') return false;
		if (filters.kind === 'action' && row.action === '') return false;
		return needle === '' || row.haystack.includes(needle);
	});
}

/** Time order; chart order then source position break ties; unparsed clocks stay last. */
export function sortTspRows<T extends TspRow>(rows: readonly T[], dir: SortDir): T[] {
	const sign = dir === 'asc' ? 1 : -1;
	return [...rows].sort((a, b) => {
		if (a.clock !== b.clock) {
			if (a.clock === null) return 1;
			if (b.clock === null) return -1;
			return sign * (a.clock < b.clock ? -1 : 1);
		}
		const chart = (CHART_ORDER.get(a.chart) ?? 0) - (CHART_ORDER.get(b.chart) ?? 0);
		return sign * (chart || a.position - b.position);
	});
}

export interface TspGroup<T extends TspRow = TspRow> {
	/** `peth|<mcId>` or `peth|none` for the rows without an MC id. */
	readonly key: string;
	readonly chart: ChartId;
	readonly mcId: string;
	readonly title: string;
	readonly rows: readonly T[];
	readonly start: string;
	readonly end: string;
	/** The MC has no MCEND row yet. */
	readonly running: boolean;
	/** Rule S: no MCEND row, but a later MC follows; null for every other group. */
	readonly closure: McClosure | null;
	/** D39: documented candle holes the MC spans, and the pill note (null when none). */
	readonly gaps: readonly DataGap[];
	readonly gapNote: string | null;
	readonly carry: number;
	readonly tail: number;
	readonly grey: number;
}

/** One group per chart and MC in order of the first row; rows keep the order given. */
export function groupTspRows<T extends TspRow>(rows: readonly T[]): TspGroup<T>[] {
	const order: string[] = [];
	const buckets = new Map<string, T[]>();
	for (const row of rows) {
		const key = `${row.chart}|${row.mcId === '' ? 'none' : row.mcId}`;
		const bucket = buckets.get(key);
		if (bucket) bucket.push(row);
		else {
			order.push(key);
			buckets.set(key, [row]);
		}
	}
	return order.map((key) => {
		const members = buckets.get(key) ?? [];
		const first = members[0];
		const last = members[members.length - 1];
		const mcId = first?.mcId ?? '';
		return {
			key,
			chart: first?.chart ?? 'peth',
			mcId,
			title: mcId === '' ? 'No MC id' : `MC ${mcId}`,
			rows: members,
			start: first?.hhmm ?? '',
			end: last?.hhmm ?? '',
			running: mcId !== '' && first?.mcEnd === null,
			closure: mcId === '' ? null : (first?.mcClosure ?? null),
			gaps: mcId === '' ? [] : (first?.mcGaps ?? []),
			gapNote: mcId === '' ? null : (first?.mcGapNote ?? null),
			carry: members.filter((member) => member.kind === 'carry').length,
			tail: members.filter((member) => member.kind === 'tail').length,
			grey: members.filter((member) => member.grey).length,
		};
	});
}

export type TspItem<T extends TspRow = TspRow> =
	| { readonly type: 'sep'; readonly key: string; readonly date: string; readonly label: string }
	| { readonly type: 'row'; readonly key: string; readonly row: T }
	| {
			readonly type: 'group';
			readonly key: string;
			readonly group: TspGroup<T>;
			readonly open: boolean;
	  };

/** Flat list: one ET date separator before the first row of each calendar date. */
export function flatItems<T extends TspRow>(rows: readonly T[]): TspItem<T>[] {
	const items: TspItem<T>[] = [];
	let current = '';
	for (const row of rows) {
		if (row.date !== '' && row.date !== current) {
			current = row.date;
			items.push({
				type: 'sep',
				key: `sep|${row.date}|${items.length}`,
				date: row.date,
				label: dateSeparatorLabel(row.date),
			});
		}
		items.push({ type: 'row', key: row.id, row });
	}
	return items;
}

/** Grouped list: a header per group, then its rows unless the group is collapsed. */
export function groupedItems<T extends TspRow>(
	groups: readonly TspGroup<T>[],
	collapsed: ReadonlySet<string>,
): TspItem<T>[] {
	return groups.flatMap((group) => {
		const open = !collapsed.has(group.key);
		const header: TspItem<T> = { type: 'group', key: `group|${group.key}`, group, open };
		return open
			? [header, ...group.rows.map((row): TspItem<T> => ({ type: 'row', key: row.id, row }))]
			: [header];
	});
}

export interface TspKpis {
	/** Transactions of the range before any filter. */
	readonly total: number;
	/** Transactions after the filters. */
	readonly shown: number;
	readonly filtered: boolean;
	readonly entry: number;
	readonly exit: number;
	/** Distinct (chart, MC id) pairs among the shown rows; rows without an MC id are not counted. */
	readonly mcCount: number;
	readonly noMcId: number;
	readonly grey: number;
	/** Listed transactions against all pipeline rows of the range (independent of the filters). */
	readonly listedOfPipeline: {
		readonly listed: number;
		readonly pipeline: number;
		readonly unlisted: number;
	};
	readonly last: { readonly time: string; readonly chart: ChartId; readonly ref: string } | null;
}

export function tspKpis(data: TspData, shown: readonly TspRow[], filtered: boolean): TspKpis {
	const mcs = new Set<string>();
	let last: TspRow | null = null;
	for (const row of shown) {
		if (row.mcId !== '') mcs.add(`${row.chart}|${row.mcId}`);
		if (row.clock !== null && (last === null || last.clock === null || row.clock >= last.clock))
			last = row;
	}
	return {
		total: data.rows.length,
		shown: shown.length,
		filtered,
		entry: shown.filter((row) => row.entry !== '').length,
		exit: shown.filter((row) => row.exit !== '').length,
		mcCount: mcs.size,
		noMcId: shown.filter((row) => row.mcId === '').length,
		grey: shown.filter((row) => row.grey).length,
		listedOfPipeline: {
			listed: data.rows.length,
			pipeline: data.pipelineRowCount,
			unlisted: data.pipelineRowCount - data.rows.length,
		},
		last: last ? { time: last.hhmm, chart: last.chart, ref: last.ref } : null,
	};
}
