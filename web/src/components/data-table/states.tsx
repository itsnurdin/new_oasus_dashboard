'use client';

import type { Column, RowData } from '@tanstack/react-table';
import { EmptyState, type EmptyStateKind } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { DataTableFeatures } from './features';

const SKELETON_WIDTHS = ['w-32', 'w-24', 'w-36', 'w-20', 'w-28'];
const SKELETON_ROW_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

export function DataTableSkeletonRows<TData extends RowData>({
	columns,
	rowCount,
}: {
	columns: Column<DataTableFeatures, TData, unknown>[];
	rowCount: number;
}) {
	return SKELETON_ROW_KEYS.slice(0, Math.min(rowCount, SKELETON_ROW_KEYS.length)).map(
		(rowKey, rowIndex) => (
			<TableRow key={rowKey} className="hover:bg-transparent">
				{columns.map((column, columnIndex) => (
					<TableCell key={column.id}>
						<Skeleton
							className={cn(
								'h-4',
								column.columnDef.meta?.skeleton ??
									SKELETON_WIDTHS[
										(rowIndex + columnIndex) % SKELETON_WIDTHS.length
									],
								column.columnDef.meta?.align === 'end' && 'ml-auto',
							)}
						/>
					</TableCell>
				))}
			</TableRow>
		),
	);
}

interface DataTableEmptyProps {
	colSpan: number;
	title: string;
	description?: string;
	kind?: EmptyStateKind;
	isFiltered?: boolean;
}

export function DataTableEmpty({
	colSpan,
	title,
	description,
	kind,
	isFiltered = false,
}: DataTableEmptyProps) {
	return (
		<TableRow className="hover:bg-transparent">
			<TableCell colSpan={colSpan} className="h-auto p-0">
				<EmptyState
					size="compact"
					kind={isFiltered ? 'search' : (kind ?? 'no-data')}
					title={isFiltered ? 'No rows match the search' : title}
					description={isFiltered ? 'Change or clear the search.' : description}
				/>
			</TableCell>
		</TableRow>
	);
}

export function DataTableError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
	return <ProblemErrorState error={error} onRetry={onRetry} size="compact" />;
}
