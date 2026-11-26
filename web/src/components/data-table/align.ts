import type { ColumnDef, RowData } from '@tanstack/react-table';
import type { DataTableFeatures } from './features';

export type ColumnAlign = 'start' | 'end';

const SAMPLE_SIZE = 25;

function valueAt<TData>(row: TData, path: string): unknown {
	let current: unknown = row;
	for (const key of path.split('.')) {
		if (current === null || typeof current !== 'object') return undefined;
		current = (current as Record<string, unknown>)[key];
	}
	return current;
}

function readerOf<TData extends RowData>(
	column: ColumnDef<DataTableFeatures, TData>,
): ((row: TData, index: number) => unknown) | null {
	if ('accessorFn' in column && typeof column.accessorFn === 'function') {
		return column.accessorFn;
	}
	if ('accessorKey' in column && column.accessorKey !== undefined) {
		const key = String(column.accessorKey);
		return (row) => valueAt(row, key);
	}
	return null;
}

export function isNumericValue(value: unknown): boolean {
	return (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'bigint';
}

export function inferColumnAlign<TData extends RowData>(
	column: ColumnDef<DataTableFeatures, TData>,
	rows: readonly TData[],
): ColumnAlign {
	if (column.meta?.align) return column.meta.align;
	const read = readerOf(column);
	if (!read) return 'start';
	let numeric = 0;
	for (const [index, row] of rows.slice(0, SAMPLE_SIZE).entries()) {
		const value = read(row, index);
		if (value === null || value === undefined || value === '') continue;
		if (!isNumericValue(value)) return 'start';
		numeric += 1;
	}
	return numeric > 0 ? 'end' : 'start';
}

export function withColumnAlign<TData extends RowData>(
	columns: ColumnDef<DataTableFeatures, TData>[],
	rows: readonly TData[],
): ColumnDef<DataTableFeatures, TData>[] {
	return columns.map((column) => {
		if ('columns' in column && Array.isArray(column.columns)) {
			return { ...column, columns: withColumnAlign(column.columns, rows) };
		}
		const align = inferColumnAlign(column, rows);
		return align === column.meta?.align
			? column
			: { ...column, meta: { ...column.meta, align } };
	});
}
