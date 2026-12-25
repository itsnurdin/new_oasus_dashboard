'use client';

import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { type RowAttributes, type VirtualColumn, VirtualTable } from '@/components/virtual-table';
import { chartById } from '@/config/charts';
import { mcClosureTitle, mcEndText } from '@/lib/mc-closure';
import {
	brokerRuleNoteOf,
	isMt5Key,
	type PipelineColumn,
	pipelineColumnsOf,
	pipelineTag,
	TAG_WIDTH,
	TSP_LOG_BROKER_KEY,
	TSP_LOG_BROKER_PIPS_KEY,
	TSP_LOG_KIND_KEY,
	TSP_LOG_MT5_COMMISSION_KEY,
	TSP_LOG_MT5_EQUITY_KEY,
	TSP_LOG_MT5_LOT_UNIT_KEY,
	TSP_LOG_MT5_MARGIN_KEY,
	TSP_LOG_MT5_PRICE_CLOSE_KEY,
	TSP_LOG_MT5_PRICE_OPEN_KEY,
	TSP_LOG_MT5_PROFIT_KEY,
	TSP_LOG_MT5_SL_KEY,
	TSP_LOG_MT5_SWAP_KEY,
	TSP_LOG_MT5_TP_KEY,
	TSP_LOG_MT5_VOLUME_KEY,
	TSP_LOG_PIPS_KEY,
	TSP_LOG_SIDE_KEY,
	TSP_LOG_STATUS_KEY,
} from '@/lib/pipeline-columns';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import { PairChip } from '../../set-story/_components/pair-chip';
import type { Mt5Join } from '../_lib/mt5-orders';
import { centisText, type RecordType } from '../_lib/pips';
import {
	type DayTotal,
	groupIspPips,
	groupPipsCentis,
	type TspLogItem,
	type TspLogRow,
	totalCounts,
	totalRef,
	totalTitle,
} from '../_lib/tsp-log-view';
import { Mt5CellView } from './mt5-cells';

/**
 * The TSP Log table (D58): ONE virtualized table (page is the scroller) for both modes. A separator, a
 * group header, a tSP-window row and an end-of-day Total pips row are all items of the same list, so every row and
 * every MC group is reachable. Time shows HH:MM; chart, trading day and full ET date + time live in the
 * row's title, aria-label and data-ref. Cells render verbatim. Status and Pips come from the sst records of the
 * row's minute; a total row is a normal table row so its sum sits under the Pips header.
 */
const cell = (row: TspLogRow, column: string) => row.source.cells[column] ?? '';
const tagOf = (row: TspLogRow, zone?: string | null): string =>
	pipelineTag(row.kind, row.grey, row.time, { zone });

function rowClass(row: TspLogRow, greyTint: boolean): string {
	const stripe = PAIR_STRIPE_CLASS[row.chart];
	return cn(
		'border-l-[3px]',
		stripe,
		row.grey && greyTint ? 'bg-not-in-prezone/6' : PAIR_TINT_CLASS[row.chart],
	);
}

function itemRowProps(item: TspLogItem, greyTint: boolean): RowAttributes {
	if (item.type === 'sep') return { 'data-slot': 'tsp-date-sep', 'data-date': item.date };
	if (item.type === 'total')
		return {
			'data-slot': 'tsp-total',
			'data-day': item.total.day,
			title: totalRef(item.total),
			'aria-label': totalRef(item.total),
			// hover:bg-raised keeps the fill under the pointer (the base row hover is 60 %).
			className: 'border-t-2 border-border bg-raised font-semibold hover:bg-raised',
		};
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
		'data-origin': row.origin,
		'data-day': row.tradingDay,
		'data-window-kind': row.windowKind,
		'data-inverted': row.inverted ? 'true' : undefined,
		'data-grey': row.grey ? 'true' : undefined,
		className: rowClass(row, greyTint),
	};
}

function pipsTone(centis: number | null): string {
	if (centis === null) return 'text-muted-foreground';
	return centis > 0 ? 'text-success' : centis < 0 ? 'text-destructive' : 'text-foreground';
}

function PipsCell({ centis, slot = 'tsp-pips' }: { centis: number | null; slot?: string }) {
	return (
		<span data-slot={slot} className={cn('font-mono tabular-nums', pipsTone(centis))}>
			{centisText(centis)}
			{centis === null ? <span className="sr-only"> (no value)</span> : null}
		</span>
	);
}

/** The window kind pill: tSP = success tone (the `#tSP-N` status class), iSP = info tone (the `#iSP` status class). */
function KindPill({ kind }: { kind: TspLogRow['windowKind'] }) {
	return (
		<Badge
			data-slot="tsp-kind"
			data-window-kind={kind}
			variant={kind === 'iSP' ? 'info' : 'success'}
			className="font-mono"
		>
			{kind}
		</Badge>
	);
}

/** D69: the type bullet of a row (`FrA` counts pips, `xPip` never does), before the verbatim status tokens. */
function TypeBullet({ type }: { type: RecordType }) {
	return (
		<Badge
			data-slot="tsp-type"
			data-record-type={type}
			variant={type === 'FrA' ? 'violet' : 'secondary'}
			className="font-mono"
		>
			<span aria-hidden="true">•</span>
			{type}
		</Badge>
	);
}

function StatusCell({ row }: { row: TspLogRow }) {
	const types = row.recordTypes ?? [];
	if (row.statuses.length === 0 && types.length === 0)
		return <span className="font-mono text-muted-foreground">—</span>;
	return (
		// One line, never wrapped: a fixed row height would clip a second line. The title is the verbatim text.
		<span
			data-slot="tsp-status"
			title={row.statuses.join(' ')}
			className="inline-flex flex-nowrap gap-1 whitespace-nowrap"
		>
			{types.map((type) => (
				<TypeBullet key={type} type={type} />
			))}
			{row.statuses.map((status) => (
				<StatusBadge key={status} status={status} className="flex-nowrap" />
			))}
		</span>
	);
}

function cellOf(
	row: TspLogRow,
	column: PipelineColumn,
	mt5?: Mt5Join,
	zone?: string | null,
): React.ReactNode {
	if (isMt5Key(column.key) && mt5)
		return <Mt5CellView cell={mt5.cellOf(row.id)} column={column.key} />;
	switch (column.key) {
		case TSP_LOG_KIND_KEY:
			return <KindPill kind={row.windowKind} />;
		case TSP_LOG_SIDE_KEY:
			return (
				<span data-slot="tsp-side" className="font-mono">
					{row.sideAction ?? (
						<span className="text-muted-foreground">
							—<span className="sr-only"> (no side)</span>
						</span>
					)}
				</span>
			);
		case TSP_LOG_BROKER_KEY:
			return row.brokerOrder === null ? (
				<span data-slot="tsp-broker" className="font-mono text-muted-foreground">
					—<span className="sr-only"> (no order)</span>
				</span>
			) : (
				<span
					data-slot="tsp-broker"
					data-inverted={row.inverted ? 'true' : undefined}
					title={
						row.inverted
							? `Inverted. ${brokerRuleNoteOf(zone)}`
							: brokerRuleNoteOf(zone)
					}
					className={cn('font-mono', row.inverted && 'font-semibold text-info')}
				>
					{row.brokerOrder}
					{row.inverted ? <span className="sr-only"> (inverted)</span> : null}
				</span>
			);
		case TSP_LOG_BROKER_PIPS_KEY:
			return <PipsCell centis={row.brokerPipsCentis} slot="tsp-broker-pips" />;
		case TSP_LOG_STATUS_KEY:
			return <StatusCell row={row} />;
		case TSP_LOG_PIPS_KEY:
			return <PipsCell centis={row.pipsCentis} />;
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

/** What a column shows on the end-of-day Total pips row (Tag: the label, Pips: the sum, Action: the counts). */
function totalCellOf(total: DayTotal, key: string): React.ReactNode {
	switch (key) {
		case 'tag':
			return (
				<span className="font-mono text-foreground">
					{totalTitle(total)} · {total.label}
				</span>
			);
		case TSP_LOG_KIND_KEY:
			return <KindPill kind={total.windowKind} />;
		case TSP_LOG_BROKER_PIPS_KEY:
			return total.brokerPipsCentis === null ? null : (
				<span
					data-slot="tsp-total-broker-pips"
					className="font-mono text-foreground tabular-nums"
				>
					{centisText(total.brokerPipsCentis)}
				</span>
			);
		case TSP_LOG_PIPS_KEY:
			return (
				<span data-slot="tsp-total-pips" className="font-mono text-foreground tabular-nums">
					{centisText(total.pipsCentis)}
					{total.pipsCentis === null ? (
						<span className="sr-only"> (no value)</span>
					) : null}
				</span>
			);
		case 'action':
			return <span className="font-mono text-foreground">{totalCounts(total)}</span>;
		case 'chart':
			return (
				<span data-slot="tsp-total-charts" className="font-mono text-foreground">
					{total.charts.length === 1 && total.charts[0] ? (
						<PairChip chart={chartById(total.charts[0])} label={total.charts[0]} />
					) : (
						<>
							{total.charts.length} charts
							<span className="sr-only"> ({total.charts.join(', ')})</span>
						</>
					)}
				</span>
			);
		default:
			return null;
	}
}

/** Numeric columns: the Pips columns and the numeric MT5 columns align to the end. */
const NUMERIC_KEYS: ReadonlySet<string> = new Set([
	TSP_LOG_PIPS_KEY,
	TSP_LOG_BROKER_PIPS_KEY,
	TSP_LOG_MT5_VOLUME_KEY,
	TSP_LOG_MT5_LOT_UNIT_KEY,
	TSP_LOG_MT5_PRICE_OPEN_KEY,
	TSP_LOG_MT5_SL_KEY,
	TSP_LOG_MT5_TP_KEY,
	TSP_LOG_MT5_PRICE_CLOSE_KEY,
	TSP_LOG_MT5_SWAP_KEY,
	TSP_LOG_MT5_COMMISSION_KEY,
	TSP_LOG_MT5_PROFIT_KEY,
	TSP_LOG_MT5_MARGIN_KEY,
	TSP_LOG_MT5_EQUITY_KEY,
]);

/** Tag, Chart, Time, Status, Pips, the other pipeline columns in the fixed order (no CrossNum), then any extra served column. */
function columnsOf(
	served: readonly string[],
	mt5?: Mt5Join,
	zone?: string | null,
): VirtualColumn<TspLogItem>[] {
	const on =
		(key: string, read: (row: TspLogRow) => React.ReactNode) =>
		(item: TspLogItem): React.ReactNode =>
			item.type === 'row'
				? read(item.row)
				: item.type === 'total'
					? totalCellOf(item.total, key)
					: null;
	return [
		{
			id: 'tag',
			header: 'Tag',
			width: TAG_WIDTH,
			sortable: false,
			cell: on('tag', (row) => (
				<span className="font-mono text-muted-foreground">{tagOf(row, zone)}</span>
			)),
		},
		{
			id: 'chart',
			header: 'Chart',
			width: 96,
			sortable: false,
			cell: on('chart', (row) => <PairChip chart={chartById(row.chart)} label={row.chart} />),
		},
		...pipelineColumnsOf(served, { variant: 'tsp-log', mt5: mt5 !== undefined, zone }).map(
			(column): VirtualColumn<TspLogItem> => ({
				id: column.key,
				header: column.label,
				width: column.width,
				sortable: false,
				headerHint: column.hint,
				align: NUMERIC_KEYS.has(column.key) ? 'end' : undefined,
				cell: on(column.key, (row) => cellOf(row, column, mt5, zone)),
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
	mt5,
	zone,
}: {
	items: readonly TspLogItem[];
	/** Every CSV column as served; the twelve known ones always show, extras follow them. */
	columns: readonly string[];
	rowHeight: number;
	label: string;
	onToggleGroup: (key: string) => void;
	empty: React.ReactNode;
	/** D61: the real MT5 orders joined to the rows; absent = the MT5 column group is not shown. */
	mt5?: Mt5Join;
	/** Zone of the rows (default Zone 1): the Prezone / Postzone split of the Tag column. */
	zone?: string | null;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const rowProps = useCallback((item: TspLogItem) => itemRowProps(item, greyTint), [greyTint]);
	const tableColumns = useMemo(() => columnsOf(columns, mt5, zone), [columns, mt5, zone]);
	return (
		<div className="rounded-2xl border border-border/80 bg-card">
			<VirtualTable<TspLogItem>
				scroll="page"
				srHints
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
								<span
									data-slot="tsp-group-pips"
									className="font-mono text-xs text-foreground tabular-nums"
								>
									{groupPipsCentis(group) === null
										? 'no pips'
										: `${centisText(groupPipsCentis(group))} pips`}
								</span>
								{groupIspPips(group) ? (
									<span
										data-slot="tsp-group-isp-pips"
										title={brokerRuleNoteOf(zone)}
										className="font-mono text-xs text-foreground tabular-nums"
									>
										{(groupIspPips(group)?.pipsCentis ?? null) === null
											? 'iSP no pips'
											: `iSP ${centisText(groupIspPips(group)?.pipsCentis ?? null)} pips`}
									</span>
								) : null}
								{group.running ? (
									<span
										data-slot="mc-end"
										title={
											group.closure
												? mcClosureTitle(group.chart, group.closure, zone)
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
