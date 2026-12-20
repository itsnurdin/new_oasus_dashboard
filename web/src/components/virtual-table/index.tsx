'use client';

import { useVirtualizer, useWindowVirtualizer, type VirtualItem } from '@tanstack/react-virtual';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef } from 'react';
import {
	ColGroup,
	ColumnStrip,
	FIXED_TABLE_CLASS,
	ScreenReaderHead,
	type StripColumn,
	useSyncedScrollX,
	widthOf,
} from '@/components/column-strip';
import { useDocumentTop } from '@/hooks/use-document-top';
import { cn } from '@/lib/utils';

/**
 * Virtualized read-only table for large result sets (Pipeline: up to 6 x 5000 CSV rows). Only the
 * rows in view (plus overscan) are in the DOM; spacer rows keep the scroll height exact. The header
 * is sticky inside the scroll box (page mode: one sticky strip above the sideways scroller, see
 * components/column-strip). Sorting is controlled by the caller (typed sort lives with the
 * data); this component only reports header clicks: none -> asc -> desc -> none.
 */
export type VirtualSortDirection = 'asc' | 'desc';

export interface VirtualSort {
	readonly columnId: string;
	readonly direction: VirtualSortDirection;
}

export interface VirtualColumn<TRow> {
	readonly id: string;
	readonly header: string;
	/** Tooltip (`title`) of the header cell. */
	readonly headerHint?: string;
	readonly align?: 'start' | 'end';
	/** Minimum width in px (columns keep their width while rows scroll in and out). */
	readonly minWidth?: number;
	/** Fixed width in px of the `scroll="page"` table (default `minWidth`, else 120). */
	readonly width?: number;
	readonly sortable?: boolean;
	readonly cell: (row: TRow) => React.ReactNode;
}

export interface VirtualTableProps<TRow> {
	readonly columns: readonly VirtualColumn<TRow>[];
	readonly rows: readonly TRow[];
	readonly getRowKey: (row: TRow, index: number) => string;
	/** Accessible name of the table, e.g. "Pipeline rows of peth". */
	readonly label: string;
	readonly rowHeight?: number;
	readonly overscan?: number;
	/** Height of the scroll box in px. */
	readonly height?: number;
	readonly sort?: VirtualSort | null;
	readonly onSortChange?: (next: VirtualSort | null) => void;
	readonly initialScrollOffset?: number;
	readonly onScrollOffsetChange?: (offset: number) => void;
	readonly empty?: React.ReactNode;
	readonly className?: string;
	/**
	 * 'box' (default): the table scrolls inside a box of `height` px. 'page': the document scrolls;
	 * only the rows near the viewport are in the DOM; the columns have fixed widths, the header is
	 * one sticky strip below the app header, and the rows scroll sideways on narrow screens with
	 * the strip following.
	 */
	readonly scroll?: 'box' | 'page';
	/** Page mode: also put each column's `headerHint` on the screen-reader header cell (default off). */
	readonly srHints?: boolean;
	/** Extra attributes of a row (className, title, aria-label, data-*). */
	readonly rowProps?: (row: TRow) => RowAttributes;
	/** A node here makes the row one full-width cell (separators, group headers); null = normal row. */
	readonly fullRow?: (row: TRow) => React.ReactNode | null;
}

export type RowAttributes = React.HTMLAttributes<HTMLTableRowElement> & {
	readonly [key: `data-${string}`]: string | undefined;
};

const DEFAULT_ROW_HEIGHT = 36;
const DEFAULT_OVERSCAN = 12;
const DEFAULT_HEIGHT = 640;

export function nextSort(
	current: VirtualSort | null | undefined,
	columnId: string,
): VirtualSort | null {
	if (!current || current.columnId !== columnId) return { columnId, direction: 'asc' };
	return current.direction === 'asc' ? { columnId, direction: 'desc' } : null;
}

function ariaSortOf(sort: VirtualSort | null | undefined, columnId: string) {
	if (!sort || sort.columnId !== columnId) return 'none' as const;
	return sort.direction === 'asc' ? ('ascending' as const) : ('descending' as const);
}

function SortIcon({ sort, columnId }: { sort: VirtualSort | null | undefined; columnId: string }) {
	const active = sort?.columnId === columnId;
	const Icon = !active
		? ChevronsUpDownIcon
		: sort.direction === 'asc'
			? ArrowUpIcon
			: ArrowDownIcon;
	return <Icon aria-hidden className={cn('size-3', !active && 'opacity-60')} />;
}

function HeaderCell<TRow>({
	column,
	sort,
	onSortChange,
}: {
	column: VirtualColumn<TRow>;
	sort: VirtualSort | null | undefined;
	onSortChange?: (next: VirtualSort | null) => void;
}) {
	const canSort = column.sortable !== false && Boolean(onSortChange);
	const isEnd = column.align === 'end';
	return (
		<th
			scope="col"
			aria-sort={canSort ? ariaSortOf(sort, column.id) : undefined}
			title={column.headerHint}
			style={column.minWidth ? { minWidth: column.minWidth } : undefined}
			className={cn(
				'h-9 bg-raised px-3 text-left align-middle text-[10px] font-semibold tracking-wider whitespace-nowrap text-muted-foreground first:pl-4 last:pr-4',
				isEnd && 'text-right',
			)}
		>
			{canSort ? (
				<button
					type="button"
					onClick={() => onSortChange?.(nextSort(sort, column.id))}
					className={cn(
						'inline-flex items-center gap-1 rounded-md outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
						isEnd && 'flex-row-reverse',
						sort?.columnId === column.id && 'text-foreground',
					)}
				>
					{column.header}
					<SortIcon sort={sort} columnId={column.id} />
				</button>
			) : (
				column.header
			)}
		</th>
	);
}

interface RowWindow {
	readonly items: readonly VirtualItem[];
	readonly paddingTop: number;
	readonly paddingBottom: number;
}

function windowOf(items: readonly VirtualItem[], totalSize: number): RowWindow {
	return {
		items,
		paddingTop: items.length > 0 ? items[0].start : 0,
		paddingBottom: items.length > 0 ? totalSize - items[items.length - 1].end : 0,
	};
}

function TableView<TRow>({
	columns,
	rows,
	getRowKey,
	label,
	rowHeight,
	window: rowWindow,
	sort,
	onSortChange,
	empty,
	sticky,
	fixed,
	rowProps,
	fullRow,
	srHints,
	scrollMargin,
}: Pick<
	VirtualTableProps<TRow>,
	| 'columns'
	| 'rows'
	| 'getRowKey'
	| 'label'
	| 'sort'
	| 'onSortChange'
	| 'empty'
	| 'rowProps'
	| 'fullRow'
	| 'srHints'
> & {
	rowHeight: number;
	window: RowWindow;
	sticky: boolean;
	/** Fixed column widths (page mode): colgroup + hidden thead; the visible header is the strip. */
	fixed: readonly StripColumn[] | null;
	scrollMargin: number;
}) {
	const { items, paddingTop, paddingBottom } = rowWindow;
	return (
		<table
			aria-label={label}
			aria-rowcount={rows.length + 1}
			className={fixed ? FIXED_TABLE_CLASS : 'w-full border-collapse text-xs'}
			style={fixed ? { minWidth: widthOf(fixed) } : undefined}
		>
			{fixed ? <ColGroup columns={fixed} /> : null}
			{fixed ? (
				<ScreenReaderHead columns={fixed} hints={srHints} />
			) : (
				<thead
					className={cn(
						'[&_tr]:border-b [&_tr]:border-border/60',
						sticky && 'sticky top-0 z-10',
					)}
				>
					<tr aria-rowindex={1}>
						{columns.map((column) => (
							<HeaderCell
								key={column.id}
								column={column}
								sort={sort}
								onSortChange={onSortChange}
							/>
						))}
					</tr>
				</thead>
			)}
			<tbody>
				{rows.length === 0 && empty ? (
					<tr>
						<td colSpan={columns.length} className="p-0">
							{empty}
						</td>
					</tr>
				) : null}
				{paddingTop - scrollMargin > 0 ? (
					<tr aria-hidden style={{ height: paddingTop - scrollMargin }}>
						<td colSpan={columns.length} />
					</tr>
				) : null}
				{items.map((item) => {
					const row = rows[item.index];
					const full = fullRow?.(row) ?? null;
					const attributes = rowProps?.(row) ?? {};
					return (
						<tr
							key={getRowKey(row, item.index)}
							aria-rowindex={item.index + 2}
							data-index={item.index}
							{...attributes}
							style={{ height: rowHeight }}
							className={cn(
								'border-b border-border/40 transition-colors hover:bg-raised/60',
								attributes.className,
							)}
						>
							{full !== null ? (
								<td colSpan={columns.length} className="p-0">
									{full}
								</td>
							) : (
								columns.map((column) => (
									<td
										key={column.id}
										className={cn(
											'px-3 align-middle whitespace-nowrap text-foreground first:pl-4 last:pr-4',
											fixed && 'overflow-hidden text-ellipsis',
											column.align === 'end' &&
												'text-right font-mono tabular-nums',
										)}
									>
										{column.cell(row)}
									</td>
								))
							)}
						</tr>
					);
				})}
				{paddingBottom > 0 ? (
					<tr aria-hidden style={{ height: paddingBottom }}>
						<td colSpan={columns.length} />
					</tr>
				) : null}
			</tbody>
		</table>
	);
}

function BoxTable<TRow>(props: VirtualTableProps<TRow>) {
	'use no memo';
	const {
		rows,
		rowHeight = DEFAULT_ROW_HEIGHT,
		overscan = DEFAULT_OVERSCAN,
		height = DEFAULT_HEIGHT,
		initialScrollOffset = 0,
		onScrollOffsetChange,
		className,
	} = props;
	const scrollRef = useRef<HTMLDivElement>(null);
	const virtualizer = useVirtualizer({
		count: rows.length,
		getScrollElement: () => scrollRef.current,
		estimateSize: () => rowHeight,
		overscan,
		initialOffset: initialScrollOffset,
	});

	// TanStack caches measurements per index: a new row height (density toggle) must re-measure.
	// biome-ignore lint/correctness/useExhaustiveDependencies: rowHeight is the re-measure trigger
	useEffect(() => {
		virtualizer.measure();
	}, [rowHeight, virtualizer]);

	// Restore the remembered offset once on mount (the virtualizer only knows it as its estimate).
	// biome-ignore lint/correctness/useExhaustiveDependencies: mount-only restore by design.
	useEffect(() => {
		const element = scrollRef.current;
		if (element && initialScrollOffset > 0) element.scrollTop = initialScrollOffset;
	}, []);

	return (
		<section
			ref={scrollRef}
			data-slot="virtual-table"
			data-scroll="box"
			aria-label={props.label}
			// biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard reachable
			tabIndex={0}
			onScroll={(event) => onScrollOffsetChange?.(event.currentTarget.scrollTop)}
			style={{ height }}
			className={cn('relative w-full overflow-auto overscroll-contain', className)}
		>
			<TableView
				{...props}
				rowHeight={rowHeight}
				window={windowOf(virtualizer.getVirtualItems(), virtualizer.getTotalSize())}
				sticky
				fixed={null}
				scrollMargin={0}
			/>
		</section>
	);
}

const DEFAULT_COLUMN_WIDTH = 120;

function stripColumnsOf<TRow>(columns: readonly VirtualColumn<TRow>[]): StripColumn[] {
	return columns.map((column) => ({
		id: column.id,
		label: column.header,
		hint: column.headerHint,
		width: column.width ?? column.minWidth ?? DEFAULT_COLUMN_WIDTH,
		align: column.align,
	}));
}

function PageTable<TRow>(props: VirtualTableProps<TRow>) {
	'use no memo';
	const { rows, rowHeight = DEFAULT_ROW_HEIGHT, overscan = DEFAULT_OVERSCAN, className } = props;
	const wrapperRef = useRef<HTMLDivElement>(null);
	const scrollMargin = useDocumentTop(wrapperRef);
	const { stripRef, bodyRef, onBodyScroll } = useSyncedScrollX();
	const strip = stripColumnsOf(props.columns);
	const virtualizer = useWindowVirtualizer({
		count: rows.length,
		estimateSize: () => rowHeight,
		overscan,
		scrollMargin,
	});
	// TanStack caches measurements per index: a new row height (density toggle) must re-measure.
	// biome-ignore lint/correctness/useExhaustiveDependencies: rowHeight is the re-measure trigger
	useEffect(() => {
		virtualizer.measure();
	}, [rowHeight, virtualizer]);
	return (
		<div
			ref={wrapperRef}
			data-slot="virtual-table-frame"
			className={cn('relative w-full', className)}
		>
			<ColumnStrip columns={strip} stripRef={stripRef} />
			<section
				ref={bodyRef}
				data-slot="virtual-table"
				data-scroll="page"
				aria-label={props.label}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard reachable
				tabIndex={0}
				onScroll={onBodyScroll}
				// relative: the sr-only (absolute) spans in the cells stay clipped by this box instead of widening the page
				className="relative w-full overflow-x-auto"
			>
				<TableView
					{...props}
					rowHeight={rowHeight}
					window={windowOf(
						virtualizer.getVirtualItems(),
						virtualizer.getTotalSize() + scrollMargin,
					)}
					sticky={false}
					fixed={strip}
					scrollMargin={scrollMargin}
				/>
			</section>
		</div>
	);
}

export function VirtualTable<TRow>(props: VirtualTableProps<TRow>) {
	return props.scroll === 'page' ? <PageTable {...props} /> : <BoxTable {...props} />;
}
