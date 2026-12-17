'use client';

import type React from 'react';
import { useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * Frozen column headers for tables that scroll sideways inside the page. An `overflow-x` box
 * breaks `position: sticky`, so the header is NOT part of the scrolling table: it is one strip
 * above the rows that sticks below the app header, uses the same fixed column widths as every
 * table under it, and follows their horizontal scroll (`useSyncedScrollX`). The strip is
 * `aria-hidden`; each table keeps its own visually hidden `<thead>` as the accessible header.
 */
export interface StripColumn {
	readonly id: string;
	readonly label: string;
	/** Fixed width in px. */
	readonly width: number;
	readonly align?: 'start' | 'end';
	/** Tooltip (`title`) of the visible header cell. */
	readonly hint?: string;
}

export const widthOf = (columns: readonly StripColumn[]): number =>
	columns.reduce((sum, column) => sum + column.width, 0);

/** Classes of every table that shares the strip: fixed layout, never narrower than its columns. */
export const FIXED_TABLE_CLASS = 'w-full table-fixed border-collapse text-xs';

export function ColGroup({ columns }: { columns: readonly StripColumn[] }) {
	return (
		<colgroup>
			{columns.map((column) => (
				<col key={column.id} style={{ width: `${column.width}px` }} />
			))}
		</colgroup>
	);
}

export const HEADER_CELL_CLASS =
	'h-9 bg-raised px-3 text-left align-middle text-[10px] font-semibold tracking-wider whitespace-nowrap text-muted-foreground first:pl-4 last:pr-4';

/**
 * The sr-only header row each table carries (the strip is aria-hidden). `hints` (default off) puts each column hint on its
 * header cell as `title`, so the accessible header carries the same rule note as the visible tooltip.
 */
export function ScreenReaderHead({
	columns,
	hints = false,
}: {
	columns: readonly StripColumn[];
	hints?: boolean;
}) {
	return (
		<thead className="sr-only">
			<tr>
				{columns.map((column) => (
					<th key={column.id} scope="col" title={hints ? column.hint : undefined}>
						{column.label}
					</th>
				))}
			</tr>
		</thead>
	);
}

export function ColumnStrip({
	columns,
	stripRef,
	className,
}: {
	columns: readonly StripColumn[];
	stripRef?: React.Ref<HTMLDivElement>;
	className?: string;
}) {
	return (
		<div
			ref={stripRef}
			data-slot="column-strip"
			aria-hidden="true"
			className={cn(
				'sticky top-[var(--app-header-h,3.5rem)] z-10 overflow-x-hidden border-b border-border/60 bg-raised',
				className,
			)}
		>
			<table className={FIXED_TABLE_CLASS} style={{ minWidth: widthOf(columns) }}>
				<ColGroup columns={columns} />
				<thead>
					<tr>
						{columns.map((column) => (
							<th
								key={column.id}
								scope="col"
								title={column.hint}
								className={cn(
									HEADER_CELL_CLASS,
									column.align === 'end' && 'text-right',
								)}
							>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
			</table>
		</div>
	);
}

/**
 * Keeps the strip and every scrolling body at the same `scrollLeft`. A body that mounts later (a
 * virtualized card) starts at the current offset. Setting an equal value fires no further scroll
 * event, so the sync cannot loop.
 */
export function useSyncedScrollX() {
	const head = useRef<HTMLElement | null>(null);
	const bodies = useRef(new Set<HTMLElement>());
	const left = useRef(0);

	const stripRef = useCallback((element: HTMLElement | null) => {
		head.current = element;
		if (element) element.scrollLeft = left.current;
	}, []);

	const bodyRef = useCallback((element: HTMLElement | null) => {
		if (!element) return;
		bodies.current.add(element);
		element.scrollLeft = left.current;
		return () => {
			bodies.current.delete(element);
		};
	}, []);

	const onBodyScroll = useCallback((event: React.UIEvent<HTMLElement>) => {
		const source = event.currentTarget;
		const next = source.scrollLeft;
		left.current = next;
		if (head.current && head.current.scrollLeft !== next) head.current.scrollLeft = next;
		for (const body of bodies.current) {
			if (body !== source && body.scrollLeft !== next) body.scrollLeft = next;
		}
	}, []);

	return { stripRef, bodyRef, onBodyScroll };
}
