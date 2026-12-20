import {
	isMt5Key,
	type PipelineColumn,
	pipelineTag,
	TSP_LOG_BROKER_KEY,
	TSP_LOG_BROKER_PIPS_KEY,
	TSP_LOG_KIND_KEY,
	TSP_LOG_PIPS_KEY,
	TSP_LOG_SIDE_KEY,
	TSP_LOG_STATUS_KEY,
} from '@/lib/pipeline-columns';
import { nonDefaultZone } from '@/lib/trading-day';
import type { PipelineRow } from '@/types/pipeline';
import { type Mt5Join, mt5Text } from './mt5-orders';
import { formatCentis } from './pips';
import {
	logRowsOf,
	type TspLogItem,
	type TspLogRow,
	totalCounts,
	totalTitle,
} from './tsp-log-view';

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

/**
 * Text of one TSP Log column of a row: stored cell text verbatim, the window kind, the sst status, the pips of the
 * minute, the broker pips (iSP), the side action as read (`Open Buy`) and the broker order (`?` = side not joined; empty = the row is no order).
 */
function logCellText(row: TspLogRow, key: string, mt5?: Mt5Join): string {
	if (isMt5Key(key)) return mt5 ? mt5Text(mt5.cellOf(row.id), key, 'csv') : '';
	if (key === TSP_LOG_KIND_KEY) return row.windowKind;
	if (key === TSP_LOG_STATUS_KEY) return row.statuses.join(' ');
	if (key === TSP_LOG_PIPS_KEY)
		return row.pipsCentis === null ? '' : formatCentis(row.pipsCentis);
	if (key === TSP_LOG_BROKER_PIPS_KEY)
		return row.brokerPipsCentis === null ? '' : formatCentis(row.brokerPipsCentis);
	if (key === TSP_LOG_SIDE_KEY) return row.sideAction ?? '';
	if (key === TSP_LOG_BROKER_KEY) return row.brokerOrder ?? '';
	return row.source.cells[key] ?? '';
}

/**
 * CSV of the TSP Log as shown (D58): Tag, Chart, then the table columns by their header labels (no CrossNum; Kind,
 * Status, Pips, Broker pips, Side (read) and Broker order after Time), one line per listed row, and one `Total pips`
 * line (`Total pips (iSP)` for the iSP windows, with Broker pips) after the last row of each trading day and kind (the
 * `total` items of the list; date separators and group headers are left out). The quoting rules are those of `csvCell`.
 * The total line carries the charts it covers in the Chart column, the trading day in the Time column, its counts in
 * the Action column and the sum in Pips. D61: with `mt5` the MT5 columns carry the real order values (empty for a row
 * that is no order, the state text in `MT5 status` for an order without a ledger row); a total line leaves them empty.
 * `zone` (default Zone 1) is the zone of the Prezone / Postzone tag.
 */
export function toTspLogCsv(
	columns: readonly PipelineColumn[],
	items: readonly TspLogItem[],
	mt5?: Mt5Join,
	zone?: string | null,
): string {
	const header = ['Tag', 'Chart', ...columns.map((column) => column.csvLabel ?? column.label)]
		.map(csvCell)
		.join(',');
	// The carrier of an order several rows share is chosen over the rows of this file, in the order written.
	const shown = mt5?.carry(logRowsOf(items));
	const body: string[] = [];
	for (const item of items) {
		if (item.type === 'row') {
			const { row } = item;
			body.push(
				[
					pipelineTag(row.kind, row.grey, row.time, { zone }),
					row.chart,
					...columns.map((column) => logCellText(row, column.key, shown)),
				]
					.map(csvCell)
					.join(','),
			);
		} else if (item.type === 'total') {
			const { total } = item;
			const cells: Record<string, string> = {
				time: `${total.label} (${total.day})`,
				[TSP_LOG_KIND_KEY]: total.windowKind,
				[TSP_LOG_PIPS_KEY]: total.pipsCentis === null ? '' : formatCentis(total.pipsCentis),
				[TSP_LOG_BROKER_PIPS_KEY]:
					total.brokerPipsCentis === null ? '' : formatCentis(total.brokerPipsCentis),
				action: totalCounts(total),
			};
			body.push(
				[
					totalTitle(total),
					total.charts.join(' '),
					...columns.map((column) => cells[column.key] ?? ''),
				]
					.map(csvCell)
					.join(','),
			);
		}
	}
	return `${[header, ...body].join('\r\n')}\r\n`;
}

/** `pipeline_all_2026-09-08_2026-09-08.csv`; a non-default zone is named after the chart: `pipeline_all_Zone-2_...`. */
export function csvFileName(chart: string, from: string, to: string, zone?: string | null): string {
	const active = nonDefaultZone(zone);
	const part = active === undefined ? '' : `_${active.replace(/[^A-Za-z0-9._-]+/g, '-')}`;
	return `pipeline_${chart}${part}_${from}_${to}.csv`;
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
