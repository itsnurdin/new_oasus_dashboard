'use client';

import type {
	CellData,
	ColumnDef,
	ColumnVisibilityState,
	PaginationState,
	RowData,
	SortingState,
	TableFeatures,
} from '@tanstack/react-table';
import { flexRender, useTable } from '@tanstack/react-table';
import type React from 'react';
import { useMemo, useState } from 'react';

import type { EmptyStateKind } from '@/components/empty-state';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/config/paging';
import { cn } from '@/lib/utils';
import { type ColumnAlign, withColumnAlign } from './align';
import { DataTableFrame } from './data-table-frame';
import { type DataTableFeatures, dataTableFeatures } from './features';
import { DataTablePagination } from './pagination';
import { DataTableSearchInput } from './search-input';
import { DataTableEmpty, DataTableError, DataTableSkeletonRows } from './states';

/**
 * Shared client-side table (trimmed from the reference DataTable): sorting, global search,
 * pagination, sticky header, loading/empty/error states. Every record is a row; nothing is merged.
 * Numeric columns are right-aligned mono tabular automatically (align inference from the reference).
 */
const NUMERIC_CELL = 'text-right font-mono tabular-nums';

declare module '@tanstack/react-table' {
	interface ColumnMeta<
		TFeatures extends TableFeatures,
		TData extends RowData,
		TValue extends CellData,
	> {
		label?: string;
		align?: ColumnAlign;
		skeleton?: string;
	}
}

export interface DataTableSearch {
	label: string;
	placeholder?: string;
}

export interface DataTableProps<TData extends RowData> {
	columns: ColumnDef<DataTableFeatures, TData>[];
	data: TData[];
	loading?: boolean;
	/** Set to render the error state (a thrown value; mapped through toProblemError). */
	error?: unknown;
	onRetry?: () => void;
	emptyTitle?: string;
	emptyDescription?: string;
	emptyKind?: EmptyStateKind;
	search?: DataTableSearch;
	defaultPageSize?: number;
	pageSizeOptions?: number[];
	defaultSorting?: SortingState;
	defaultColumnVisibility?: ColumnVisibilityState;
	getRowId?: (row: TData, index: number) => string;
	toolbar?: React.ReactNode;
	framed?: boolean;
	stickyHeader?: boolean;
}

export function DataTable<TData extends RowData>({
	columns,
	data,
	loading = false,
	error,
	onRetry,
	emptyTitle = 'No data',
	emptyDescription,
	emptyKind,
	search,
	defaultPageSize = DEFAULT_PAGE_SIZE,
	pageSizeOptions = [...PAGE_SIZE_OPTIONS],
	defaultSorting = [],
	defaultColumnVisibility = {},
	getRowId,
	toolbar,
	framed = true,
	stickyHeader = true,
}: DataTableProps<TData>) {
	'use no memo';
	const [sorting, setSorting] = useState<SortingState>(defaultSorting);
	const [globalFilter, setGlobalFilter] = useState('');
	const [columnVisibility, setColumnVisibility] =
		useState<ColumnVisibilityState>(defaultColumnVisibility);
	const [pagination, setPagination] = useState<PaginationState>({
		pageIndex: 0,
		pageSize: defaultPageSize,
	});

	const alignedColumns = useMemo(() => withColumnAlign(columns, data), [columns, data]);

	const table = useTable({
		features: dataTableFeatures,
		data,
		columns: alignedColumns,
		state: { sorting, globalFilter, columnVisibility, pagination },
		onSortingChange: setSorting,
		onGlobalFilterChange: setGlobalFilter,
		onColumnVisibilityChange: setColumnVisibility,
		onPaginationChange: setPagination,
		autoResetPageIndex: false,
		...(getRowId ? { getRowId } : {}),
	});

	const rows = table.getRowModel().rows;
	const visibleColumns = table.getVisibleLeafColumns();
	const filteredRowCount = table.getFilteredRowModel().rows.length;
	const hasError = error !== undefined && error !== null && !loading;

	return (
		<DataTableFrame framed={framed}>
			{search || toolbar ? (
				<div className="flex flex-wrap items-center gap-2 border-b border-border/60 p-3">
					{search ? (
						<DataTableSearchInput
							value={globalFilter}
							onChange={(value) => {
								setGlobalFilter(value);
								setPagination((prev) => ({ ...prev, pageIndex: 0 }));
							}}
							label={search.label}
							placeholder={search.placeholder}
						/>
					) : null}
					{toolbar}
				</div>
			) : null}

			{hasError ? (
				<DataTableError error={error} onRetry={onRetry} />
			) : (
				<Table aria-busy={loading || undefined}>
					<TableHeader className={cn(stickyHeader && 'sticky top-0 z-10')}>
						{table.getHeaderGroups().map((headerGroup) => (
							<TableRow key={headerGroup.id} className="hover:bg-transparent">
								{headerGroup.headers.map((header) => {
									const sortState = header.column.getIsSorted();
									const ariaSort = header.column.getCanSort()
										? sortState === 'asc'
											? 'ascending'
											: sortState === 'desc'
												? 'descending'
												: 'none'
										: undefined;
									return (
										<TableHead
											key={header.id}
											colSpan={header.colSpan}
											aria-sort={ariaSort}
											className={cn(
												header.column.columnDef.meta?.align === 'end' &&
													'text-right',
											)}
										>
											{header.isPlaceholder
												? null
												: flexRender(
														header.column.columnDef.header,
														header.getContext(),
													)}
										</TableHead>
									);
								})}
							</TableRow>
						))}
					</TableHeader>
					<TableBody>
						{loading ? (
							<DataTableSkeletonRows
								columns={visibleColumns}
								rowCount={pagination.pageSize}
							/>
						) : rows.length === 0 ? (
							<DataTableEmpty
								colSpan={visibleColumns.length}
								title={emptyTitle}
								description={emptyDescription}
								kind={emptyKind}
								isFiltered={globalFilter !== '' && data.length > 0}
							/>
						) : (
							rows.map((row) => (
								<TableRow key={row.id} className="group/row">
									{row.getVisibleCells().map((cell) => (
										<TableCell
											key={cell.id}
											className={cn(
												cell.column.columnDef.meta?.align === 'end' &&
													NUMERIC_CELL,
											)}
										>
											{flexRender(
												cell.column.columnDef.cell,
												cell.getContext(),
											)}
										</TableCell>
									))}
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
			)}
			{hasError ? null : (
				<DataTablePagination
					pageIndex={pagination.pageIndex}
					pageSize={pagination.pageSize}
					pageCount={table.getPageCount()}
					totalRows={filteredRowCount}
					loading={loading}
					pageSizeOptions={pageSizeOptions}
					onPageChange={(pageIndex) => table.setPageIndex(pageIndex)}
					onPageSizeChange={(pageSize) => table.setPageSize(pageSize)}
				/>
			)}
		</DataTableFrame>
	);
}

export { DataTableColumnHeader, sortableHeader } from './column-header';
export type { DataTableFeatures } from './features';
export { DataTablePagination } from './pagination';
export { type DataTableSearchConfig, DataTableSearchInput } from './search-input';
