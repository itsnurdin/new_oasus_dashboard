'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { type VirtualColumn, type VirtualSort, VirtualTable } from '@/components/virtual-table';
import type { ChartId } from '@/config/charts';
import type { PipelineRow } from '@/services/pipeline/types';
import { usePipelineScroll } from '@/stores/pipeline-scroll';
import type { ColumnKind } from '../_lib/typed-sort';

/** Wide text columns keep a readable width (the current page widened `AQGTAtype`). */
const MIN_WIDTH: Readonly<Record<string, number>> = { time: 150, TpPdLtime: 150, AQGTAtype: 300 };
const DEFAULT_MIN_WIDTH = 90;
const TIME_COLUMNS = new Set(['time', 'TpPdLtime']);

function cellOf(column: string, kind: ColumnKind) {
	const mono = kind === 'number' || TIME_COLUMNS.has(column) || column === 'MC_id';
	return (row: PipelineRow) => {
		const value = row.cells[column] ?? '';
		if (value === '') return <span className="text-muted-foreground">—</span>;
		return mono ? <span className="font-mono tabular-nums">{value}</span> : value;
	};
}

export function pipelineVirtualColumns(
	columns: readonly string[],
	kinds: Readonly<Record<string, ColumnKind>>,
): VirtualColumn<PipelineRow>[] {
	return columns.map((column) => {
		const kind = kinds[column] ?? 'text';
		return {
			id: column,
			header: column,
			align: kind === 'number' ? 'end' : 'start',
			minWidth: MIN_WIDTH[column] ?? DEFAULT_MIN_WIDTH,
			cell: cellOf(column, kind),
		};
	});
}

interface PipelineTableProps {
	chart: ChartId;
	/** Query identity (date range); scroll memory resets when it changes. */
	scope: string;
	columns: readonly string[];
	kinds: Readonly<Record<string, ColumnKind>>;
	rows: readonly PipelineRow[];
	sort: VirtualSort | null;
	onSortChange: (next: VirtualSort | null) => void;
	emptyTitle: string;
	emptyDescription: string;
}

/** Mount it with `key={scope + chart}` so each tab restores its own remembered offset. */
export function PipelineTable({
	chart,
	scope,
	columns,
	kinds,
	rows,
	sort,
	onSortChange,
	emptyTitle,
	emptyDescription,
}: PipelineTableProps) {
	const [initialOffset] = useState(() => usePipelineScroll.getState().offsetOf(scope, chart));
	return (
		<div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs">
			<VirtualTable
				label={`Pipeline rows of ${chart}`}
				columns={pipelineVirtualColumns(columns, kinds)}
				rows={rows}
				getRowKey={(row) => row.id}
				sort={sort}
				onSortChange={onSortChange}
				initialScrollOffset={initialOffset}
				onScrollOffsetChange={(offset) =>
					usePipelineScroll.getState().remember(scope, chart, offset)
				}
				empty={
					<EmptyState
						kind="no-data"
						size="compact"
						title={emptyTitle}
						description={emptyDescription}
					/>
				}
			/>
		</div>
	);
}
