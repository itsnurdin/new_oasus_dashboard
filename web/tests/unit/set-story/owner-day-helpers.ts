import { readFileSync } from 'node:fs';
import { hasStatus } from '@/app/(dashboard)/set-story/_lib/filters';
import { CHART_IDS, CHARTS, type ChartId } from '@/config/charts';
import type { McRowInput } from '@/lib/mc-ownership';
import { pipelineChunksOf } from '@/lib/pipeline-chunks';
import { OWNER_LOOKAHEAD_DAYS, ownerSpanOf } from '@/lib/sst-owner';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import { addTradingDays, tradingDayOf } from '@/lib/trading-day';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { OwnerDayResult, SetStoryChart } from '@/types/sst';
import { parseCsv, type StoredRow } from '../single-story/nomcid-helpers';

/**
 * Real-data helpers of the D44 tests. The sst side is a read-only dump of the live table (`OWNER_SST_DUMP`, columns
 * id,timestamp,date,pair,type,zone,detection_zone,status,pips,glossary,created_at,aq_num,aq_type,action,story_action,
 * max_cap,max_cap_cum; the ET clock is stored as +00, D19). The pipeline side is `NOMCID_LIVE_DIR`. Both are optional
 * inputs: the live tests skip without them. Nothing here reads a secret or the VM.
 */
export interface DumpRecord extends SstRecord {
	readonly pair: string;
}

const number = (text: string | undefined): number | null => {
	if (text === undefined || text.trim() === '') return null;
	const value = Number(text);
	return Number.isNaN(value) ? null : value;
};
const text = (value: string | undefined): string | null =>
	value === undefined || value === '' ? null : value;

/**
 * The `glossary` column of the dump is a Postgres text[] literal (`{}`, `{a,b}`, `{"pass RT - {RT Scan}",plain}`; a backslash escapes the next character). The API
 * serves it as an array of strings (`schemas/sst`), so the entries are returned verbatim, in order.
 */
export function glossaryOf(literal: string | undefined): string[] {
	const body = (literal ?? '').trim();
	if (body === '' || body === '{}') return [];
	if (!body.startsWith('{') || !body.endsWith('}'))
		throw new Error(`glossary is not a Postgres array literal: ${body}`);
	const entries: string[] = [];
	let current = '';
	let inQuotes = false;
	for (let at = 1; at < body.length - 1; at++) {
		const char = body[at];
		if (inQuotes) {
			if (char === '\\') current += body[++at];
			else if (char === '"') inQuotes = false;
			else current += char;
		} else if (char === '"') {
			inQuotes = true;
		} else if (char === ',') {
			entries.push(current);
			current = '';
		} else current += char;
	}
	entries.push(current);
	return entries;
}

/** Every row of the dump with timestamp in `YYYY-MM-DDTHH:MM:SS+00:00` form (the API form). */
export function readSstDump(file: string): DumpRecord[] {
	const [head = [], ...body] = parseCsv(readFileSync(file, 'utf8'));
	return body
		.filter((cells) => cells.length > 1)
		.map((cells) => {
			const at = (key: string) => cells[head.indexOf(key)];
			const timestamp = `${(at('timestamp') ?? '').replace(' ', 'T').replace(/\+00$/, '')}+00:00`;
			return {
				id: Number(at('id')),
				timestamp,
				date: at('date') ?? '',
				pair: at('pair') ?? '',
				story_action: text(at('story_action')),
				type: text(at('type')),
				detection_zone: text(at('detection_zone')),
				zone: at('zone') ?? '',
				status: text(at('status')),
				pips: number(at('pips')),
				aq_num: number(at('aq_num')),
				aq_type: text(at('aq_type')),
				action: text(at('action')),
				max_cap: number(at('max_cap')),
				max_cap_cum: number(at('max_cap_cum')),
				glossary: glossaryOf(at('glossary')),
			};
		});
}

/** `GET /sst/grouped` of one clock day, as the API serves it: the six charts, records ASC, latest non-None status. */
export function clockChartsOf(records: readonly DumpRecord[], day: string): SetStoryChart[] {
	const mine = records.filter((record) => tradingDayOf(record.timestamp) === day);
	const pairs = [...new Set(mine.map((record) => record.pair))];
	return toSetStoryCharts({
		success: true,
		pairs_count: pairs.length,
		data: pairs.map((pair) => {
			const own = mine.filter((record) => record.pair === pair);
			const latest = [...own]
				.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp) || b.id - a.id)
				.find((record) => hasStatus(record.status));
			return {
				pair,
				zone: 'Zone 1',
				status: latest?.status ?? null,
				count: own.length,
				records: own,
			};
		}),
	});
}

export type PipelineTables = Readonly<Record<ChartId, readonly McRowInput[]>>;
const DATE = /^\d{4}-\d{2}-\d{2}/;

export function pipelineTablesOf(
	stored: Readonly<Record<ChartId, readonly StoredRow[]>>,
): PipelineTables {
	return Object.fromEntries(
		CHART_IDS.map((chart) => [
			chart,
			stored[chart].map((row) => ({
				time: row.time,
				mcId: row.MC_id,
				mr: row.MR,
				exitType: row.ExitType,
				tpPdLtime: row.TpPdLtime,
			})),
		]),
	) as unknown as PipelineTables;
}

/** The pipeline rows the hook loads for the requested days `day .. endDay` (default one day): the aligned chunks of `ownerSpanOf`. */
export function loadedRowsOf(
	tables: PipelineTables,
	day: string,
	perChartLimit = Number.POSITIVE_INFINITY,
	endDay = day,
) {
	const chunks = pipelineChunksOf(ownerSpanOf({ start: day, end: endDay }));
	const from = chunks[0].from;
	const to = chunks[chunks.length - 1].to;
	const rows = Object.fromEntries(
		CHART_IDS.map((chart) => [
			chart,
			tables[chart].filter((row) => {
				const date = (DATE.exec(row.time)?.[0] ?? '') as string;
				return date >= from && date <= to;
			}),
		]),
	) as Record<ChartId, McRowInput[]>;
	const capped = CHART_IDS.filter((chart) => rows[chart].length >= perChartLimit);
	return { rows, loadedFrom: from, capped };
}

/** What the page of a RANGE of consecutive trading days shows (clock windows first..last+3 plus the chunked pipeline load). */
export function rangeOf(
	days: readonly string[],
	records: readonly DumpRecord[],
	tables: PipelineTables | null,
): Map<string, OwnerDayResult> {
	const first = days[0];
	const last = days[days.length - 1];
	const clock = new Map<string, SetStoryChart[]>();
	for (
		let at = first;
		at <= addTradingDays(last, OWNER_LOOKAHEAD_DAYS);
		at = addTradingDays(at, 1)
	)
		clock.set(at, clockChartsOf(records, at));
	const loaded = tables
		? loadedRowsOf(tables, first, Number.POSITIVE_INFINITY, last)
		: { rows: null, loadedFrom: null, capped: [] as ChartId[] };
	return ownerDaysOf({ days: [...days], clock, ...loaded });
}

/** What the page of one trading day shows (clock windows D..D+3 plus the chunked pipeline load). */
export function pageOf(
	day: string,
	records: readonly DumpRecord[],
	tables: PipelineTables | null,
	perChartLimit?: number,
): OwnerDayResult {
	const clock = new Map<string, SetStoryChart[]>();
	for (let shift = 0; shift <= OWNER_LOOKAHEAD_DAYS; shift++) {
		const clockDay = addTradingDays(day, shift);
		clock.set(clockDay, clockChartsOf(records, clockDay));
	}
	const loaded = tables
		? loadedRowsOf(tables, day, perChartLimit)
		: { rows: null, loadedFrom: null, capped: [] as ChartId[] };
	const result = ownerDaysOf({ days: [day], clock, ...loaded }).get(day);
	if (!result) throw new Error(`no page for ${day}`);
	return result;
}

export const chartOf = (charts: readonly SetStoryChart[], id: ChartId): SetStoryChart => {
	const entry = charts.find((chart) => chart.chart?.id === id);
	if (!entry) throw new Error(`${id} card missing`);
	return entry;
};

export const idsOf = (charts: readonly SetStoryChart[]): number[] =>
	charts.flatMap((chart) => chart.records.map((record) => record.id));

export { CHARTS };
