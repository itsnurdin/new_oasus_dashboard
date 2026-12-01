import { XIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChartMarker, MarkerField } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';
import type { BarTooltip } from '../_lib/bar-tooltip';
import { stampOf } from '../_lib/chart-markers';

/** A record built without tooltip fields still shows its text and detail. */
function fieldsOf(record: ChartMarker): readonly MarkerField[] {
	if (record.fields) return record.fields;
	const detail = record.detail ? [{ name: 'detail', values: [record.detail] }] : [];
	return [{ name: 'text', values: [record.text] }, ...detail];
}

function RecordItem({ record }: { record: ChartMarker }) {
	const time = stampOf(record.ms)?.slice(11) ?? '';
	return (
		<li
			data-slot="tooltip-record"
			className="flex flex-col gap-0.5 border-t border-border pt-1 first:border-t-0 first:pt-0"
		>
			<span className="font-mono text-muted-foreground tabular-nums">{time} ET</span>
			<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2">
				{fieldsOf(record).map((field) => (
					<div key={field.name} className="contents">
						<dt className="text-muted-foreground">{field.name}</dt>
						<dd className="m-0 font-mono break-all">
							{field.values.map((value, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a glossary may repeat a token.
								<span key={index} className="block">
									{value}
								</span>
							))}
						</dd>
					</div>
				))}
			</dl>
		</li>
	);
}

/** Records whose box ends inside the visible part of the (unscrolled) list; all of them when it fits. */
function useVisibleCount(list: HTMLElement | null, total: number, deps: unknown): number {
	const [visible, setVisible] = useState(total);
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the content changes.
	useLayoutEffect(() => {
		if (!list || list.scrollHeight <= list.clientHeight) {
			setVisible(total);
			return;
		}
		const bottom = list.getBoundingClientRect().top + list.clientHeight;
		const items = Array.from(list.querySelectorAll('[data-slot="tooltip-record"]'));
		setVisible(items.filter((item) => item.getBoundingClientRect().bottom <= bottom).length);
	}, [list, total, deps]);
	return visible;
}

export interface BarTooltipViewProps {
	readonly tooltip: BarTooltip;
	readonly box: { readonly left: number; readonly width: number };
	readonly pinned: boolean;
	readonly onClose: () => void;
}

/**
 * The bar tooltip, a DOM overlay inside the chart figure. Hovering: it never takes pointer events
 * (the crosshair keeps working under it) and, when the records do not fit, says how many it shows.
 * Pinned (click on a bar): a non-modal dialog that takes pointer events, with a focusable scrollable
 * record list, closed by Escape, its close button or a click outside. Its height is capped to the
 * figure, so the figure never clips it. Every record of the bar is listed; none is dropped.
 */
export function BarTooltipView({ tooltip, box, pinned, onClose }: BarTooltipViewProps) {
	const [list, setList] = useState<HTMLDivElement | null>(null);
	const listRef = useRef<HTMLDivElement | null>(null);
	const visible = useVisibleCount(pinned ? null : list, tooltip.total, tooltip);
	const { ohlc } = tooltip;

	useEffect(() => {
		if (pinned) listRef.current?.focus({ preventScroll: true });
	}, [pinned]);

	return (
		<div
			{...(pinned
				? { role: 'dialog', 'aria-label': `Pinned bar · ${tooltip.heading}` }
				: { role: 'tooltip' })}
			data-slot="bar-tooltip"
			data-pinned={pinned || undefined}
			style={{ left: box.left, width: box.width }}
			className={cn(
				'absolute top-2 z-10 flex max-h-[calc(100%-16px)] flex-col gap-1.5 rounded-md border bg-popover p-2 text-xs text-popover-foreground shadow-md',
				pinned ? 'pointer-events-auto border-primary' : 'pointer-events-none border-border',
			)}
		>
			<div className="flex items-start justify-between gap-2">
				<p className="m-0 font-mono font-semibold tabular-nums">{tooltip.heading}</p>
				{pinned ? (
					<button
						type="button"
						aria-label="Close pinned bar details"
						onClick={onClose}
						className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
					>
						<XIcon aria-hidden className="size-3.5" />
					</button>
				) : null}
			</div>
			{ohlc ? (
				<p className="m-0 font-mono tabular-nums">
					O {ohlc.open} · H {ohlc.high} · L {ohlc.low} · C {ohlc.close}
				</p>
			) : (
				<p className="m-0 text-muted-foreground">No candle in this bar</p>
			)}
			{tooltip.total > 0 ? (
				<>
					<p className="m-0 text-muted-foreground">
						{tooltip.total} {tooltip.total === 1 ? 'record' : 'records'} on this bar
						{pinned ? ' · Escape or × to close' : ' · Click to pin'}
					</p>
					{!pinned && visible < tooltip.total ? (
						<p data-slot="tooltip-overflow" className="m-0 font-semibold">
							Showing {visible} of {tooltip.total} · click the bar to pin and scroll ·
							all in the marker table
						</p>
					) : null}
					<div
						ref={(node) => {
							listRef.current = node;
							setList(node);
						}}
						{...(pinned
							? {
									role: 'group',
									'aria-label': `Records · ${tooltip.heading}`,
									tabIndex: 0,
								}
							: {})}
						data-slot="tooltip-records"
						className={cn(
							'min-h-0 shrink outline-none focus-visible:ring-2 focus-visible:ring-ring',
							pinned ? 'overflow-y-auto' : 'overflow-hidden',
						)}
					>
						{tooltip.groups.map((group) => (
							<section key={group.kind} className="flex flex-col gap-1 pt-1">
								<p className="m-0 text-xs font-semibold">
									{group.title} ({group.records.length})
								</p>
								<ul className="m-0 flex list-none flex-col gap-1 p-0">
									{group.records.map((record) => (
										<RecordItem key={record.id} record={record} />
									))}
								</ul>
							</section>
						))}
					</div>
				</>
			) : null}
		</div>
	);
}
