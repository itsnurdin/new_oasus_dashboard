'use client';

import { useWindowVirtualizer } from '@tanstack/react-virtual';
import type React from 'react';
import { useRef } from 'react';
import { useDocumentTop } from '@/hooks/use-document-top';
import { cn } from '@/lib/utils';

export interface WindowedListProps<TItem> {
	readonly items: readonly TItem[];
	readonly getKey: (item: TItem, index: number) => string;
	readonly renderItem: (item: TItem, index: number) => React.ReactNode;
	/** First guess of an item's height in px; the real height is measured once the item mounts. */
	readonly estimateSize: number;
	readonly overscan?: number;
	/** Plural noun of the items for the count line, e.g. "trading days". */
	readonly noun: string;
	readonly className?: string;
	/** Class of each item wrapper; use bottom padding for the gap (it is part of the measured height). */
	readonly itemClassName?: string;
}

const DEFAULT_OVERSCAN = 2;
const COUNT_FORMAT = new Intl.NumberFormat('en-US');

/**
 * Window of tall, variable-height blocks (a trading day, a Magnetic Cycle card) for the Full Month
 * range (D20: no cap, every block reachable). The PAGE is the scroller: only the blocks near the
 * viewport are in the DOM, each is measured with `measureElement`, and the list keeps the exact
 * total height. The total count is always visible. Limitation: the browser's find (Cmd-F) only
 * sees the mounted blocks.
 */
export function WindowedList<TItem>({
	items,
	getKey,
	renderItem,
	estimateSize,
	overscan = DEFAULT_OVERSCAN,
	noun,
	className,
	itemClassName,
}: WindowedListProps<TItem>) {
	'use no memo';
	const wrapperRef = useRef<HTMLDivElement>(null);
	const scrollMargin = useDocumentTop(wrapperRef);
	const virtualizer = useWindowVirtualizer({
		count: items.length,
		estimateSize: () => estimateSize,
		overscan,
		scrollMargin,
		getItemKey: (index) => getKey(items[index], index),
	});
	return (
		<div className={cn('flex flex-col gap-3', className)}>
			<p
				data-slot="windowed-count"
				className="m-0 font-mono text-xs text-muted-foreground tabular-nums"
			>
				{COUNT_FORMAT.format(items.length)} {noun} in range. Only the ones near the viewport
				are drawn while you scroll; browser find (Cmd-F) sees only those.
			</p>
			<div
				ref={wrapperRef}
				data-slot="windowed-list"
				data-total={items.length}
				className="relative w-full"
				style={{ height: virtualizer.getTotalSize() }}
			>
				{virtualizer.getVirtualItems().map((item) => (
					<div
						key={item.key}
						ref={virtualizer.measureElement}
						data-index={item.index}
						className={cn('absolute top-0 left-0 w-full', itemClassName)}
						style={{ transform: `translateY(${item.start - scrollMargin}px)` }}
					>
						{renderItem(items[item.index], item.index)}
					</div>
				))}
			</div>
		</div>
	);
}
