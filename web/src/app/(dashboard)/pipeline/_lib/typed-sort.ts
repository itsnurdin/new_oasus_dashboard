import type { VirtualSort } from '@/components/virtual-table';
import type { PipelineRow } from '@/services/pipeline/types';

/**
 * Typed sort and search for Pipeline rows. Every CSV cell is text, so a column's kind is detected
 * from its values: a column whose every non-empty value is a decimal number sorts numerically,
 * any other column sorts as natural text ("C5" < "C10"). Empty cells always sort last. The sort is
 * stable (ties keep the served order) and returns a new array.
 */
export type ColumnKind = 'number' | 'text';

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const TEXT_COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function isNumericText(value: string): boolean {
	return DECIMAL.test(value.trim());
}

export function detectColumnKind(rows: readonly PipelineRow[], column: string): ColumnKind {
	let numeric = 0;
	for (const row of rows) {
		const value = row.cells[column] ?? '';
		if (value.trim() === '') continue;
		if (!isNumericText(value)) return 'text';
		numeric += 1;
	}
	return numeric > 0 ? 'number' : 'text';
}

export function detectColumnKinds(
	rows: readonly PipelineRow[],
	columns: readonly string[],
): Readonly<Record<string, ColumnKind>> {
	return Object.fromEntries(columns.map((column) => [column, detectColumnKind(rows, column)]));
}

export function compareCells(a: string, b: string, kind: ColumnKind): number {
	if (kind === 'number') return Number(a) - Number(b);
	return TEXT_COLLATOR.compare(a, b);
}

export function sortPipelineRows(
	rows: readonly PipelineRow[],
	sort: VirtualSort | null | undefined,
	kind: ColumnKind,
): PipelineRow[] {
	if (!sort) return [...rows];
	const sign = sort.direction === 'asc' ? 1 : -1;
	return rows
		.map((row, index) => ({ row, index, value: (row.cells[sort.columnId] ?? '').trim() }))
		.sort((a, b) => {
			const aEmpty = a.value === '';
			const bEmpty = b.value === '';
			if (aEmpty || bEmpty) return aEmpty === bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
			return sign * compareCells(a.value, b.value, kind) || a.index - b.index;
		})
		.map((entry) => entry.row);
}

/** Case-insensitive substring search over every column; safe for any cell value. */
export function searchPipelineRows(
	rows: readonly PipelineRow[],
	columns: readonly string[],
	query: string,
): PipelineRow[] {
	const needle = query.trim().toLowerCase();
	if (needle === '') return [...rows];
	return rows.filter((row) =>
		columns.some((column) => (row.cells[column] ?? '').toLowerCase().includes(needle)),
	);
}
