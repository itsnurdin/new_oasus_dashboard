'use client';

import { useCallback } from 'react';
import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { type RowAttributes, type VirtualColumn, VirtualTable } from '@/components/virtual-table';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import { stampOf } from '../_lib/chart-markers';

/**
 * The accessible alternative to the canvas: every marker of the chart as one row, time ascending
 * (records without a parseable time last, marked). One virtualized table, the page is the scroller.
 * Chart, trading day and full ET date + time live in each row's title, aria-label and data-ref.
 */
const COLUMNS: readonly VirtualColumn<ChartMarker>[] = [
	{
		id: 'kind',
		header: 'Kind',
		minWidth: 72,
		cell: (row) => (row.kind === 'sst' ? 'SST' : 'PIPE'),
	},
	{
		id: 'time',
		header: 'Time (ET)',
		minWidth: 150,
		cell: (row) => (
			<span className="font-mono tabular-nums">{stampOf(row.ms) ?? 'unparsed time'}</span>
		),
	},
	{
		id: 'text',
		header: 'Story action / transaction',
		minWidth: 280,
		cell: (row) => <span className="font-mono break-words whitespace-normal">{row.text}</span>,
	},
	{
		id: 'detail',
		header: 'Status / AQ',
		minWidth: 140,
		cell: (row) => (
			<span className="font-mono break-words whitespace-normal">{row.detail ?? ''}</span>
		),
	},
	{
		id: 'prezone',
		header: 'Prezone',
		minWidth: 120,
		cell: (row) => (row.grey ? 'not in Prezone yet' : ''),
	},
];

function markerRowProps(row: ChartMarker, greyTint: boolean): RowAttributes {
	return {
		'data-slot': 'marker-row',
		'data-kind': row.kind,
		'data-ref': row.ref,
		title: row.ref,
		'aria-label': row.ref,
		className: cn(
			'border-l-[3px]',
			PAIR_STRIPE_CLASS[row.chart],
			row.grey && greyTint ? 'bg-not-in-prezone/10' : PAIR_TINT_CLASS[row.chart],
		),
	};
}

export function MarkerTable({
	markers,
	rowHeight,
	label,
}: {
	markers: readonly ChartMarker[];
	rowHeight: number;
	label: string;
}) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const rowProps = useCallback((row: ChartMarker) => markerRowProps(row, greyTint), [greyTint]);
	return (
		<VirtualTable
			columns={COLUMNS}
			rows={markers}
			getRowKey={(row) => row.id}
			label={label}
			rowHeight={rowHeight}
			scroll="page"
			rowProps={rowProps}
		/>
	);
}
