'use client';

import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { type RowAttributes, type VirtualColumn, VirtualTable } from '@/components/virtual-table';
import { chartById } from '@/config/charts';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import { PairChip } from '../../set-story/_components/pair-chip';
import type { TspItem, TspRow } from '../_lib/tsp-view';

/**
 * The Single Story table: ONE virtualized table (page is the scroller) for both modes. A separator, a
 * group header and a transaction row are all items of the same list, so every row and every MC
 * group is reachable. Time shows HH:MM; chart, trading day and full ET date + time live in the
 * row's title, aria-label and data-ref. Cells render verbatim.
 */
const KNOWN_COLUMNS = [
	'time',
	'MC_id',
	'MR',
	'crossnum',
	'EntryType',
	'ExitType',
	'AQnum',
	'AQGTAtype',
	'TpPdLnum',
	'TpPdLtime',
	'action',
	'route',
] as const;

const KNOWN = new Set<string>(KNOWN_COLUMNS);

const cell = (row: TspRow, column: string) => row.source.cells[column] ?? '';

function tagOf(row: TspRow): string {
	return [row.kind, row.grey ? 'not in Prezone yet' : ''].filter(Boolean).join(' · ');
}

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

function columnsOf(extra: readonly string[]): VirtualColumn<TspItem>[] {
	const on =
		(read: (row: TspRow) => React.ReactNode) =>
		(item: TspItem): React.ReactNode =>
			item.type === 'row' ? read(item.row) : null;
	const mono = (column: string) =>
		on((row) => <span className="font-mono">{cell(row, column)}</span>);
	return [
		{
			id: 'time',
			header: 'Time (ET)',
			minWidth: 72,
			sortable: false,
			cell: on((row) => (
				<time
					className="font-mono font-semibold tabular-nums"
					dateTime={row.clock ? row.clock.replace(' ', 'T') : undefined}
				>
					{row.hhmm}
				</time>
			)),
		},
		{
			id: 'chart',
			header: 'Chart',
			sortable: false,
			cell: on((row) => <PairChip chart={chartById(row.chart)} label={row.chart} />),
		},
		{
			id: 'tag',
			header: 'Tag',
			sortable: false,
			cell: on((row) => (
				<span className="font-mono text-muted-foreground">{tagOf(row)}</span>
			)),
		},
		{ id: 'mc', header: 'MC', sortable: false, cell: mono('MC_id') },
		{ id: 'mr', header: 'MR', sortable: false, cell: mono('MR') },
		{ id: 'cross', header: 'Cross', sortable: false, cell: mono('crossnum') },
		{ id: 'entry', header: 'Entry', sortable: false, cell: mono('EntryType') },
		{ id: 'exit', header: 'Exit', sortable: false, cell: mono('ExitType') },
		{
			id: 'aq',
			header: 'AQ',
			align: 'end',
			sortable: false,
			cell: on((row) => cell(row, 'AQnum') || '—'),
		},
		{ id: 'aqgta', header: 'AQ GTA', sortable: false, cell: mono('AQGTAtype') },
		{
			id: 'tppdl',
			header: 'TpPdL',
			sortable: false,
			cell: on((row) => {
				const time = cell(row, 'TpPdLtime');
				return (
					<span className="font-mono" title={time || undefined}>
						{cell(row, 'TpPdLnum')}
						{time ? ` · ${time.slice(11, 16) || time}` : ''}
					</span>
				);
			}),
		},
		{ id: 'action', header: 'Action', sortable: false, cell: mono('action') },
		{ id: 'route', header: 'Route', sortable: false, cell: mono('route') },
		...extra.map(
			(column): VirtualColumn<TspItem> => ({
				id: `x:${column}`,
				header: column,
				sortable: false,
				cell: mono(column),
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
	/** Every CSV column as served; unknown ones are appended so nothing is hidden. */
	columns: readonly string[];
	rowHeight: number;
	label: string;
	onToggleGroup: (key: string) => void;
	empty: React.ReactNode;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const rowProps = useCallback((item: TspItem) => itemRowProps(item, greyTint), [greyTint]);
	const tableColumns = useMemo(
		() => columnsOf(columns.filter((column) => !KNOWN.has(column))),
		[columns],
	);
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
									<span className="font-mono text-xs text-foreground">
										still running
									</span>
								) : null}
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
