import { readFileSync } from 'node:fs';
import {
	buildPipelineView,
	type PipelineInput,
	type PipelineViewRow,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import type { ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { addTradingDays } from '@/lib/trading-day';
import { calendarSpanOf } from '@/lib/trading-range';
import type { PipelineRow } from '@/types/pipeline';

/** Rows of the Sept + Oct 2026 pipeline files as the API serves them: one id per row, time order. */
export interface StoredRow {
	readonly time: string;
	readonly MR: string;
	readonly MC_id: string;
	readonly action: string;
	readonly EntryType: string;
	readonly ExitType: string;
	readonly TpPdLtime: string;
}

export const NO_INDEX = createPrezoneIndex([]);

export function toPipelineRows(chart: ChartId, stored: readonly StoredRow[]): PipelineRow[] {
	return stored.map((row, index) => ({ id: `${chart}#${index}`, cells: { ...row } }));
}

export function inputOf(row: PipelineRow): PipelineInput {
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

/** The rows the page would hand to buildPipelineView for one trading day (calendar span, as client.tsx). */
export function dayRows(rows: readonly PipelineRow[], day: string): PipelineRow[] {
	const span = calendarSpanOf({ start: day, end: day });
	return rows.filter((row) => {
		const date = (row.cells.time ?? '').slice(0, 10);
		return date >= span.from && date <= span.to;
	});
}

export function rangeView(
	chart: ChartId,
	rows: readonly PipelineRow[],
	range: { readonly from: string; readonly to: string },
	adopt = true,
	closure = true,
): PipelineViewRow<PipelineRow>[] {
	return buildPipelineView(chart, rows, inputOf, NO_INDEX, range, { adopt, closure });
}

export function dayView(
	chart: ChartId,
	rows: readonly PipelineRow[],
	day: string,
	adopt = true,
	closure = true,
): PipelineViewRow<PipelineRow>[] {
	return buildPipelineView(
		chart,
		dayRows(rows, day),
		inputOf,
		NO_INDEX,
		{ from: day, to: day },
		{ adopt, closure },
	);
}

export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (quoted) {
			if (char !== '"') cell += char;
			else if (text[i + 1] === '"') {
				cell += '"';
				i++;
			} else quoted = false;
		} else if (char === '"') quoted = true;
		else if (char === ',') {
			row.push(cell);
			cell = '';
		} else if (char === '\n') {
			row.push(cell);
			rows.push(row);
			row = [];
			cell = '';
		} else if (char !== '\r') cell += char;
	}
	if (cell !== '' || row.length > 0) rows.push([...row, cell]);
	return rows;
}

const STORED_KEYS: readonly (keyof StoredRow)[] = [
	'time',
	'MR',
	'MC_id',
	'action',
	'EntryType',
	'ExitType',
	'TpPdLtime',
];

/** One live rows file (`<chart>_V5_maincrypto.csv`) as the API serves it: stable time sort. */
export function readLiveRows(dir: string, chart: ChartId): StoredRow[] {
	const [head = [], ...body] = parseCsv(
		readFileSync(`${dir}/${chart}_V5_maincrypto.csv`, 'utf8'),
	);
	const rows = body
		.filter((cells) => cells.length > 1)
		.map((cells) => {
			const at = (key: string) => (cells[head.indexOf(key)] ?? '').trim();
			return Object.fromEntries(
				STORED_KEYS.map((key) => [key, at(key)]),
			) as unknown as StoredRow;
		});
	return rows
		.map((row, position) => ({ row, position }))
		.sort((a, b) =>
			a.row.time === b.row.time ? a.position - b.position : a.row.time < b.row.time ? -1 : 1,
		)
		.map((entry) => entry.row);
}

/** Every trading day of the Sept + Oct 2026 files, 2026-09-01 .. 2026-10-31 (61 days). */
export function tradingDaysOfSeptOct(): string[] {
	const days: string[] = [];
	for (let day = '2026-09-01'; day <= '2026-10-31'; day = addTradingDays(day, 1)) days.push(day);
	return days;
}
