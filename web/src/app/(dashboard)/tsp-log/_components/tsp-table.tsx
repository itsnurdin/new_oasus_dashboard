'use client';

import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { type RowAttributes, type VirtualColumn, VirtualTable } from '@/components/virtual-table';
import { chartById } from '@/config/charts';
import { mcClosureTitle, mcEndText } from '@/lib/mc-closure';
import {
	type PipelineColumn,
	pipelineColumnsOf,
	pipelineTag,
	TAG_WIDTH,
} from '@/lib/pipeline-columns';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import { PairChip } from '../../set-story/_components/pair-chip';
import type { TspItem, TspRow } from '../_lib/tsp-view';

/**
 * The TSP Log table: ONE virtualized table (page is the scroller) for both modes. A separator, a
 * group header and a transaction row are all items of the same list, so every row and every MC
 * group is reachable. Time shows HH:MM; chart, trading day and full ET date + time live in the
 * row's title, aria-label and data-ref. Cells render verbatim.
 */
const cell = (row: TspRow, column: string) => row.source.cells[column] ?? '';
const tagOf = (row: TspRow): string => pipelineTag(row.kind, row.grey, row.time);

function rowClass(row: TspRow, greyTint: boolean): string {
	const stripe = PAIR_STRIPE_CLASS[row.chart];
	return cn(
		'border-l-[3px]',
		stripe,
		row.grey && greyTint ? 'bg-not-in-prezone/6' : PAIR_TINT_CLASS[row.chart],
	);
}

function itemRowProps(item: TspItem, greyTint: boolean): RowAttributes {
	if (item.type === 'sep') return { 'data-slot': 'tsp-date-sep', 'data-date': item.date };
	if (item.type === 'group')
		return {
			'data-slot': 'tsp-group',
			'data-group': item.group.key,
			title: `${item.group.chart} · ${item.group.title}`,
		};
	const { row } = item;
	return {
		'data-slot': 'tsp-row',
		title: row.ref,
		'aria-label': row.ref,
		'data-ref': row.ref,
		'data-chart': row.chart,
		'data-kind': row.kind || 'own',
		'data-grey': row.grey ? 'true' : undefined,
		className: rowClass(row, greyTint),
	};
}

function cellOf(row: TspRow, column: PipelineColumn): React.ReactNode {
	switch (column.key) {
		case 'time':
			return (
				<time
					className="font-mono font-semibold tabular-nums"
					dateTime={row.clock ? row.clock.replace(' ', 'T') : undefined}
				>
					{row.hhmm}
				</time>
			);
		case 'AQnum':
			return <span className="font-mono">{cell(row, 'AQnum') || '—'}</span>;
		default:
			return <span className="font-mono">{cell(row, column.key)}</span>;
	}
}

/** Tag, Chart, the twelve pipeline columns in the fixed order, then any extra served column. */
function columnsOf(served: readonly string[]): VirtualColumn<TspItem>[] {
	const on =
		(read: (row: TspRow) => React.ReactNode) =>
		(item: TspItem): React.ReactNode =>
			item.type === 'row' ? read(item.row) : null;
	return [
		{
			id: 'tag',
			header: 'Tag',
			width: TAG_WIDTH,
			sortable: false,
			cell: on((row) => (
				<span className="font-mono text-muted-foreground">{tagOf(row)}</span>
			)),
		},
		{
			id: 'chart',
			header: 'Chart',
			width: 96,
			sortable: false,
			cell: on((row) => <PairChip chart={chartById(row.chart)} label={row.chart} />),
		},
		...pipelineColumnsOf(served).map(
			(column): VirtualColumn<TspItem> => ({
				id: column.key,
				header: column.label,
				width: column.width,
				sortable: false,
				cell: on((row) => cellOf(row, column)),
			}),
		),
	];
}

export function TspTable({
	items,
	columns,
	rowHeight,
	label,
	onToggleGroup,
	empty,
}: {
	items: readonly TspItem[];
	/** Every CSV column as served; the twelve known ones always show, extras follow them. */
	columns: readonly string[];
	rowHeight: number;
	label: string;
	onToggleGroup: (key: string) => void;
	empty: React.ReactNode;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const rowProps = useCallback((item: TspItem) => itemRowProps(item, greyTint), [greyTint]);
	const tableColumns = useMemo(() => columnsOf(columns), [columns]);
	return (
		<div className="rounded-2xl border border-border/80 bg-card">
			<VirtualTable<TspItem>
				scroll="page"
				label={label}
				columns={tableColumns}
				rows={items}
				getRowKey={(item) => item.key}
				rowHeight={rowHeight}
				rowProps={rowProps}
				empty={empty}
				fullRow={(item) => {
					if (item.type === 'sep')
						return (
							<div className="flex h-full items-center bg-raised px-4 font-mono text-[11px] font-semibold text-muted-foreground">
								{item.label}
							</div>
						);
					if (item.type === 'group') {
						const { group, open } = item;
						const Icon = open ? ChevronDownIcon : ChevronRightIcon;
						return (
							<button
								type="button"
								aria-expanded={open}
								onClick={() => onToggleGroup(group.key)}
								className="flex h-full w-full items-center gap-3 bg-raised px-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
							>
								<Icon aria-hidden className="size-4 shrink-0" />
								<span className="font-mono text-sm font-semibold">
									{group.title}
								</span>
								<PairChip chart={chartById(group.chart)} label={group.chart} />
								<span className="font-mono text-xs text-muted-foreground">
									{group.start} - {group.end} ET
								</span>
								<span className="font-mono text-xs text-muted-foreground tabular-nums">
									{group.rows.length} {group.rows.length === 1 ? 'row' : 'rows'}
								</span>
								{group.running ? (
									<span
										data-slot="mc-end"
										title={
											group.closure
												? mcClosureTitle(group.chart, group.closure)
												: undefined
										}
										className="font-mono text-xs text-foreground"
									>
										{mcEndText(null, group.closure)}
									</span>
								) : null}
								{group.gapNote ? <DataGapPill note={group.gapNote} /> : null}
								{group.carry > 0 ? (
									<span className="font-mono text-xs text-foreground">
										carry {group.carry}
									</span>
								) : null}
								{group.tail > 0 ? (
									<span className="font-mono text-xs text-foreground">
										tail {group.tail}
									</span>
								) : null}
								{group.grey > 0 ? (
									<span className="font-mono text-xs text-muted-foreground">
										not in Prezone yet {group.grey}
									</span>
								) : null}
							</button>
						);
					}
					return null;
				}}
			/>
		</div>
	);
}
