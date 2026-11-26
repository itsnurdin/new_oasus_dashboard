import type { PipelineRow } from '@/services/pipeline/types';

/**
 * RFC 4180 CSV of the rows the user sees (current chart, search and sort), columns in table order.
 * Values are written verbatim. A cell that starts with `=`, `@`, TAB or CR gets a leading `'` so a
 * spreadsheet does not run it as a formula (OWASP CSV injection); `+` / `-` are kept because they
 * start domain tokens such as `+2ndC` / `-1stC`.
 */
const FORMULA_START = /^[=@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

export function csvCell(value: string): string {
	const safe = FORMULA_START.test(value) ? `'${value}` : value;
	return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(columns: readonly string[], rows: readonly PipelineRow[]): string {
	const header = columns.map(csvCell).join(',');
	const body = rows.map((row) =>
		columns.map((column) => csvCell(row.cells[column] ?? '')).join(','),
	);
	return `${[header, ...body].join('\r\n')}\r\n`;
}

export function csvFileName(chart: string, from: string, to: string): string {
	return `pipeline_${chart}_${from}_${to}.csv`;
}

/** Browser download of a CSV string (client only). */
export function downloadCsv(fileName: string, csv: string): void {
	const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = fileName;
	anchor.click();
	URL.revokeObjectURL(url);
}
