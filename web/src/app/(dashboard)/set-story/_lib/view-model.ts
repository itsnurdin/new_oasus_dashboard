import type { ChartDef, ChartId } from '@/config/charts';
import { CHARTS } from '@/config/charts';
import { gapMarkOfRecord } from '@/lib/data-gaps';
import {
	formatEtDateTime,
	formatEtTime,
	labelOf,
	nonDefaultZone,
	type TradingDay,
	tradingDayOf,
} from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import type { OwnerPointer, SetStoryChart, SstOwnedRecord } from '@/types/sst';
import { chartSelected, recordMatches, type SetStoryFilters, type VisibleChart } from './filters';
import { rtScanOnZeroSp, type ShownRecord } from './rt-scan';

/**
 * View model of one trading-day block of the Set Story page. Pure: components only render it.
 * Records are shown with the RT Scan entry on its 0SP row and `fail RT` on the normal xPip row of that pair (D32, D34,
 * `rt-scan.ts`, display only; the CSV export is built from the stored records, `storedVisibleCharts`).
 * Nothing is dropped: a chart hidden by a filter becomes a collapsed section that keeps its
 * record count, and every record keeps a context ref (chart, trading day, full ET date + time).
 */
export type ViewMode = 'chart' | 'merge';
export type ViewLayout = 'table' | 'cards';
export type SortDir = 'asc' | 'desc';

export interface RecordRef {
	readonly chart: string;
	/** Trading day of the zone the clock value belongs to (the page day when the time is unparseable). */
	readonly day: TradingDay;
	readonly dayLabel: string;
	/** `YYYY-MM-DD` ET calendar date, '' when unparseable. */
	readonly date: string;
	/** `HH:MM` ET, or the raw timestamp text. */
	readonly time: string;
	/** `YYYY-MM-DD HH:MM ET`, or the raw timestamp text. */
	readonly dateTime: string;
	/** `fxeth · 7-8 Sep · 2026-09-08 02:55 ET`: title, aria-label and data-ref of a row or card. */
	readonly text: string;
}

/**
 * The context ref of a record. `zone` (the dataset zone on show) is named at the end of the text only when it is not the
 * default Zone 1, so a Zone 1 ref stays exactly what it was.
 */
export function contextRefOf(
	chart: string,
	pageDay: TradingDay,
	record: SstOwnedRecord,
	zone?: string | null,
): RecordRef {
	const zoneSuffix = nonDefaultZone(zone) === undefined ? '' : ` · ${zone}`;
	const ms = Date.parse(record.timestamp);
	if (Number.isNaN(ms)) {
		const dayLabel = labelOf(pageDay, zone);
		return {
			chart,
			day: pageDay,
			dayLabel,
			date: '',
			time: record.timestamp,
			dateTime: record.timestamp,
			text: `${chart} · ${dayLabel} · ${record.timestamp} (unparsed time)${zoneSuffix}`,
		};
	}
	// D44: a record listed on its owner day names that day; the clock day it was stored on follows in the text.
	const owner = record.displayOwner;
	// An unconfigured zone has no trading day of its own: the page day the API served the record on stands.
	const day = owner?.ownerDay ?? tradingDayOf(ms, zone) ?? pageDay;
	const dayLabel = labelOf(day, zone);
	const dateTime = formatEtDateTime(ms);
	return {
		chart,
		day,
		dayLabel,
		date: dateTime.slice(0, 10),
		time: formatEtTime(ms),
		dateTime,
		text: `${chart} · ${dayLabel} · ${dateTime}${zoneSuffix}${owner ? ` (clock day ${labelOf(owner.clockDay, zone)})` : ''}`,
	};
}

export interface FlatRecord {
	readonly record: ShownRecord;
	readonly chartKey: string;
	readonly chart: ChartDef | undefined;
	/** Chart id, or the raw pair for a pair outside the six. */
	readonly chartLabel: string;
	readonly ref: RecordRef;
	/** Clock value as a number for sorting; null when unparseable. */
	readonly ms: number | null;
}

/** `moved-away` (D44): the chart has no record on this day, but records of its clock window are listed on an earlier day. */
export type SectionState = 'rows' | 'no-data' | 'moved-away' | 'no-match' | 'hidden';

export interface ChartSection {
	readonly entry: SetStoryChart;
	readonly key: string;
	readonly chartLabel: string;
	readonly state: SectionState;
	/** Every record of the chart on this day, before any filter. */
	readonly total: number;
	/** Filtered records in ascending order (the page reverses minute groups for `desc`). */
	readonly rows: readonly FlatRecord[];
	/** D44: records of this chart's clock window that an earlier owner day lists (one entry per MC); never filtered. */
	readonly pointers: readonly OwnerPointer[];
}

export interface DayView {
	readonly sections: readonly ChartSection[];
	/** All visible records of all charts, sorted by time in the view direction. */
	readonly merged: readonly FlatRecord[];
	readonly shown: number;
	readonly total: number;
	/** D44: every pointer of every chart of the day (also those of a chart hidden by a filter). */
	readonly pointers: readonly OwnerPointer[];
	/** `no-records`: the day holds nothing; `no-match`: it holds records but none match. */
	readonly empty: 'none' | 'no-records' | 'no-match';
}

interface BuildInput {
	readonly charts: readonly SetStoryChart[];
	readonly day: TradingDay;
	readonly filters: SetStoryFilters;
	readonly hiddenCharts: readonly ChartId[];
	readonly dir: SortDir;
}

const NO_POINTERS: readonly OwnerPointer[] = [];
const CHART_ORDER = new Map<string, number>(CHARTS.map((chart, index) => [chart.id, index]));

function orderOf(label: string): number {
	return CHART_ORDER.get(label) ?? CHARTS.length;
}

/** D39: the record with its `data gap` mark when it lies in a documented candle hole or is the iSP / MC row of an MC that spans one. */
function withGapMark(
	chart: string,
	record: ShownRecord,
	ref: RecordRef,
	zone?: string,
): ShownRecord {
	if (ref.date === '') return record;
	const mark = gapMarkOfRecord(chart, `${ref.date} ${ref.time}`, record.story_action, zone);
	return mark === null ? record : { ...record, displayGap: mark };
}

function flatOf(
	entry: SetStoryChart,
	record: ShownRecord,
	day: TradingDay,
	zone?: string,
): FlatRecord {
	const chartLabel = entry.chart?.id ?? entry.pair;
	const ms = Date.parse(record.timestamp);
	const ref = contextRefOf(chartLabel, day, record, zone);
	return {
		record: withGapMark(chartLabel, record, ref, zone),
		chartKey: entry.key,
		chart: entry.chart,
		chartLabel,
		ref,
		ms: Number.isNaN(ms) ? null : ms,
	};
}

/** Time ascending, then chart order, then id; unparseable times go last. `desc` reverses it all. */
export function sortFlat(rows: readonly FlatRecord[], dir: SortDir): FlatRecord[] {
	const sorted = [...rows].sort((a, b) => {
		if (a.ms === null || b.ms === null) {
			if (a.ms === b.ms) return a.record.id - b.record.id;
			return a.ms === null ? 1 : -1;
		}
		return (
			a.ms - b.ms ||
			orderOf(a.chartLabel) - orderOf(b.chartLabel) ||
			a.record.id - b.record.id
		);
	});
	return dir === 'asc' ? sorted : sorted.reverse();
}

function stateOf(hidden: boolean, total: number, matched: number, pointers: number): SectionState {
	if (hidden) return 'hidden';
	if (total === 0) return pointers > 0 ? 'moved-away' : 'no-data';
	return matched === 0 ? 'no-match' : 'rows';
}

export function buildDayView({ charts, day, filters, hiddenCharts, dir }: BuildInput): DayView {
	const sections = charts.map((entry): ChartSection => {
		const chartLabel = entry.chart?.id ?? entry.pair;
		const hidden =
			!chartSelected(entry, filters.chart) ||
			(entry.chart !== undefined && hiddenCharts.includes(entry.chart.id));
		const pointers = entry.pointers ?? NO_POINTERS;
		const matched = rtScanOnZeroSp(entry.records)
			.filter((record) => recordMatches(record, filters))
			.map((record) => flatOf(entry, record, day, filters.datasetZone));
		return {
			entry,
			key: entry.key,
			chartLabel,
			state: stateOf(hidden, entry.records.length, matched.length, pointers.length),
			total: entry.records.length,
			rows: hidden ? [] : matched,
			pointers,
		};
	});
	const merged = sortFlat(
		sections.flatMap((section) => section.rows),
		dir,
	);
	const total = sections.reduce((sum, section) => sum + section.total, 0);
	return {
		sections,
		merged,
		shown: merged.length,
		total,
		pointers: sections.flatMap((section) => section.pointers),
		empty: total === 0 ? 'no-records' : merged.length === 0 ? 'no-match' : 'none',
	};
}

/**
 * The visible rows of a day view as STORED records (CSV export): same sections, same row filter and order, but each row
 * is looked up by record id in the chart's raw `entry.records`, so no D34 / D37 display rewrite or copy reaches the CSV.
 * Hidden charts are left out; a row whose id is not found keeps its shown record (never dropped).
 */
export function storedVisibleCharts(view: DayView): VisibleChart[] {
	return view.sections
		.filter((section) => section.state !== 'hidden')
		.map(({ entry, rows }) => {
			const byId = new Map<number, SstRecord>();
			for (const record of entry.records)
				if (!byId.has(record.id)) byId.set(record.id, record);
			return { entry, records: rows.map((row) => byId.get(row.record.id) ?? row.record) };
		});
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue 8 Sep 2026 ET" for an ET calendar date `YYYY-MM-DD`. */
export function dateSeparatorLabel(date: string): string {
	const [year, month, dayOfMonth] = date.split('-').map(Number);
	const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()];
	return `${weekday} ${dayOfMonth} ${MONTHS[month - 1]} ${year} ET`;
}

/** True when the rows span more than one ET calendar date (unparseable rows have no date). */
export function dateSeparatorsNeeded(rows: readonly FlatRecord[]): boolean {
	return new Set(rows.map((row) => row.ref.date).filter((date) => date !== '')).size > 1;
}

export type SeparatedEntry =
	| { readonly kind: 'sep'; readonly date: string; readonly label: string }
	| { readonly kind: 'row'; readonly row: FlatRecord };

/** Rows with one ET date separator before the first row of each date (only when dates differ). */
export function withDateSeparators(rows: readonly FlatRecord[]): SeparatedEntry[] {
	if (!dateSeparatorsNeeded(rows)) return rows.map((row) => ({ kind: 'row', row }));
	const out: SeparatedEntry[] = [];
	let current = '';
	for (const row of rows) {
		const date = row.ref.date;
		if (date !== '' && date !== current) {
			current = date;
			out.push({ kind: 'sep', date, label: dateSeparatorLabel(date) });
		}
		out.push({ kind: 'row', row });
	}
	return out;
}
