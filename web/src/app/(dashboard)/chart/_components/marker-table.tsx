'use client';

import { SearchIcon } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { PAIR_STRIPE_CLASS, PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';
import { Segmented } from '@/components/segmented/segmented';
import { type RowAttributes, type VirtualColumn, VirtualTable } from '@/components/virtual-table';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';
import { useViewSettings } from '@/stores/view-settings';
import { stampOf } from '../_lib/chart-markers';
import {
	filterMarkers,
	KIND_LABEL,
	type LayerCounts,
	MARKER_LAYERS,
	type MarkerLayer,
} from '../_lib/marker-filter';

/**
 * The accessible alternative to the canvas and the third stage of the workbench (D28): every
 * marker of the chart as one row, time ascending (records without a parseable time last, marked).
 * Tabs narrow to one layer, the search to matching rows; the header always says "N of M". A row
 * click (or Enter / Space) pins its bar and brings it into view; rows of the pinned bar are
 * highlighted. One virtualized table, the page is the scroller. Chart, trading day and full ET
 * date + time live in each row's title, aria-label and data-ref.
 */
const dash = (value: string | undefined) => (value === undefined || value === '' ? '—' : value);

const COLUMNS: readonly VirtualColumn<ChartMarker>[] = [
	{
		id: 'time',
		header: 'Time (ET)',
		width: 150,
		cell: (row) => (
			<span className="font-mono tabular-nums">{stampOf(row.ms) ?? 'unparsed time'}</span>
		),
	},
	{ id: 'kind', header: 'Layer', width: 72, cell: (row) => KIND_LABEL[row.kind] },
	{
		id: 'text',
		header: 'Event / transaction / story action',
		width: 340,
		cell: (row) => (
			<span
				className={cn(
					'font-mono break-words whitespace-normal',
					row.kind === 'cycle' && 'font-semibold',
				)}
			>
				{row.text}
			</span>
		),
	},
	{
		id: 'detail',
		header: 'Status / AQ',
		width: 200,
		cell: (row) => (
			<span className="font-mono break-words whitespace-normal">
				{row.kind === 'cycle' ? '—' : dash(row.detail)}
			</span>
		),
	},
	{
		id: 'prezone',
		header: 'Prezone',
		width: 140,
		cell: (row) => (row.grey ? 'not in Prezone yet' : ''),
	},
	{
		id: 'mc',
		header: 'MC',
		width: 290,
		cell: (row) => (
			<span className="font-mono break-all whitespace-normal">{dash(row.mc)}</span>
		),
	},
	{
		id: 'num',
		header: 'TpPdL#',
		width: 76,
		cell: (row) => <span className="font-mono tabular-nums">{dash(row.origin?.num)}</span>,
	},
	{
		id: 'tppdltime',
		header: 'TpPdLtime',
		width: 168,
		cell: (row) => <span className="font-mono tabular-nums">{dash(row.origin?.clock)}</span>,
	},
	{
		id: 'mr',
		header: 'MR',
		width: 88,
		cell: (row) => <span className="font-mono">{dash(row.mr)}</span>,
	},
];

const rowKey = (row: ChartMarker) => row.id;

const TAB_LABEL: Readonly<Record<MarkerLayer, string>> = {
	all: 'All',
	cycle: 'Cycle',
	pipe: 'PIPE',
	sst: 'SST',
};

export interface MarkerTableProps {
	readonly markers: readonly ChartMarker[];
	readonly counts: LayerCounts;
	readonly layer: MarkerLayer;
	readonly query: string;
	readonly onLayer: (layer: MarkerLayer) => void;
	readonly onQuery: (query: string) => void;
	/** The pinned bar (chart seconds) and the bar of a record. */
	readonly pinned: number | null;
	readonly barOfMarker: (marker: ChartMarker) => number | null;
	readonly onPick: (marker: ChartMarker) => void;
	readonly rowHeight: number;
	readonly label: string;
}

export function MarkerTable({
	markers,
	counts,
	layer,
	query,
	onLayer,
	onQuery,
	pinned,
	barOfMarker,
	onPick,
	rowHeight,
	label,
}: MarkerTableProps) {
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const rows = useMemo(() => filterMarkers(markers, layer, query), [markers, layer, query]);
	const rowProps = useCallback(
		(row: ChartMarker): RowAttributes => {
			const placed = row.ms !== null;
			const isPinned = placed && pinned !== null && barOfMarker(row) === pinned;
			return {
				'data-slot': 'marker-row',
				'data-kind': row.kind,
				'data-ref': row.ref,
				'data-pinned': isPinned ? 'true' : undefined,
				title: placed ? `${row.ref} · click to pin this bar` : row.ref,
				// The context ref first (chart · trading day · date time ET), then what the record is.
				'aria-label': `${row.ref} · ${KIND_LABEL[row.kind]} · ${row.text === '' ? '—' : row.text}${isPinned ? ' · pinned bar' : ''}`,
				'aria-current': isPinned ? 'true' : undefined,
				tabIndex: placed ? 0 : undefined,
				onClick: placed ? () => onPick(row) : undefined,
				onKeyDown: placed
					? (event) => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								onPick(row);
							}
						}
					: undefined,
				className: cn(
					'border-l-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
					PAIR_STRIPE_CLASS[row.chart],
					placed && 'cursor-pointer hover:bg-raised',
					isPinned
						? 'bg-primary/10 ring-1 ring-primary ring-inset'
						: row.grey && greyTint
							? 'bg-not-in-prezone/6'
							: PAIR_TINT_CLASS[row.chart],
				),
			};
		},
		[greyTint, pinned, barOfMarker, onPick],
	);
	return (
		<section data-slot="marker-section" className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="m-0 text-sm font-semibold">Markers · every record as a row</h2>
					<Segmented
						label="Marker layer"
						value={layer}
						options={MARKER_LAYERS.map((value) => ({
							value,
							label: `${TAB_LABEL[value]} ${counts[value]}`,
						}))}
						onChange={onLayer}
					/>
					<span
						data-slot="marker-shown"
						className="font-mono text-xs text-muted-foreground tabular-nums"
					>
						{rows.length} of {markers.length} rows
					</span>
				</div>
				<label className="relative w-full sm:w-72">
					<span className="sr-only">Search markers</span>
					<SearchIcon
						aria-hidden
						className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
					/>
					<input
						type="search"
						value={query}
						onChange={(event) => onQuery(event.target.value)}
						placeholder="Search time, event, transaction, MC, TpPdL#…"
						className="h-8 w-full rounded-md border border-border bg-card pr-2.5 pl-8 text-xs outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
					/>
				</label>
			</div>
			{rows.length === 0 ? (
				<p className="m-0 rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
					No marker matches “{query}” in {TAB_LABEL[layer]}. Clear the search or pick
					another tab: all {markers.length} records stay available.
				</p>
			) : (
				<VirtualTable
					columns={COLUMNS}
					rows={rows}
					getRowKey={rowKey}
					label={label}
					rowHeight={rowHeight}
					scroll="page"
					rowProps={rowProps}
				/>
			)}
		</section>
	);
}
