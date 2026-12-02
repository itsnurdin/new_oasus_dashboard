import { useLayoutEffect, useRef, useState } from 'react';
import type { ChartId } from '@/config/charts';
import type { MarkerKind } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';
import type { PairCandle } from '@/types/pairs';
import { type HoverSummary, hoverCardBox } from '../_lib/hover-summary';
import { KIND_LABEL } from '../_lib/marker-filter';
import { spreadText } from '../_lib/spread';

/**
 * Stage 1 of the workbench (D28): a small card next to the cursor while a bar with records is
 * hovered. It names the bar (chart · trading day · date time ET · candle size), its close,
 * volume and spread (D29), the TpPdL origin it links to, the counts per layer and the first detections with their
 * verbatim text; "+N more" names what it does not list. It never takes pointer events, so the
 * crosshair keeps working; clicking the bar pins it in the inspector, which lists every record.
 */
const KIND_ORDER: readonly MarkerKind[] = ['sst', 'cycle', 'pipe'];

export interface HoverCardProps {
	readonly chart: ChartId;
	readonly heading: string;
	readonly summary: HoverSummary;
	readonly candle: PairCandle | null;
	readonly origin: string | null;
	readonly point: { readonly x: number; readonly y: number };
	readonly figure: { readonly width: number; readonly height: number };
}

export function HoverCard({
	chart,
	heading,
	summary,
	candle,
	origin,
	point,
	figure,
}: HoverCardProps) {
	const ref = useRef<HTMLDivElement>(null);
	const [height, setHeight] = useState(140);
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the content changes.
	useLayoutEffect(() => {
		if (ref.current) setHeight(ref.current.offsetHeight);
	}, [heading, summary]);
	const box = hoverCardBox(point.x, point.y, figure, height);
	return (
		<div
			ref={ref}
			role="tooltip"
			data-slot="bar-tooltip"
			style={{ left: box.left, top: box.top, width: box.width }}
			className="pointer-events-none absolute z-20 flex flex-col gap-1.5 rounded-md border border-border bg-popover p-2 text-xs text-popover-foreground shadow-md"
		>
			<p className="m-0 font-mono text-[11px] font-semibold tabular-nums">{heading}</p>
			{summary.events.length > 0 ? (
				<p className="m-0 flex flex-wrap gap-1">
					{summary.events.map((event) => (
						<span
							key={event}
							className="rounded-sm border border-border bg-raised px-1 font-mono text-[10.5px]"
						>
							{event}
						</span>
					))}
				</p>
			) : null}
			<dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
				{origin ? (
					<>
						<dt className="text-muted-foreground">TpPdL origin</dt>
						<dd className="m-0 text-right font-mono tabular-nums">{origin}</dd>
					</>
				) : null}
				<dt className="text-muted-foreground">Close / Vol</dt>
				<dd className="m-0 text-right font-mono tabular-nums">
					{candle ? `${candle.close} · ${candle.volume ?? '—'}` : 'no candle in this bar'}
				</dd>
				{candle ? (
					<>
						<dt className="text-muted-foreground">Spread</dt>
						<dd className="m-0 text-right font-mono tabular-nums">
							{spreadText(chart, candle.spread)}
						</dd>
					</>
				) : null}
			</dl>
			<p className="m-0 flex flex-wrap gap-1">
				{KIND_ORDER.filter((kind) => summary.counts[kind] > 0).map((kind) => (
					<span
						key={kind}
						className="rounded-sm border border-border px-1 font-mono text-[10px] tabular-nums"
					>
						{summary.counts[kind]} {KIND_LABEL[kind]}
					</span>
				))}
			</p>
			<ul className="m-0 flex list-none flex-col gap-0.5 border-t border-border p-0 pt-1">
				{summary.lines.map((line) => (
					<li key={line.id} className="grid grid-cols-[auto_1fr] gap-x-1.5">
						<span className="font-mono text-[10px] text-muted-foreground tabular-nums">
							{KIND_LABEL[line.kind]} {line.time}
						</span>
						<span className="font-mono text-[11px] break-words">{line.text}</span>
					</li>
				))}
			</ul>
			<p className={cn('m-0 border-t border-border pt-1 text-[10px] text-muted-foreground')}>
				{summary.more > 0 ? `+${summary.more} more · ` : ''}
				{summary.total} {summary.total === 1 ? 'record' : 'records'} on this bar · click to
				pin and inspect all
			</p>
		</div>
	);
}
