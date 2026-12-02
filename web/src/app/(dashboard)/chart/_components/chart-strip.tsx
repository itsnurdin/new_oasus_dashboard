import { LinkIcon, PinIcon, XIcon } from 'lucide-react';

/**
 * Strip on top of the chart card (D28): what is pinned (with an unpin button), the TpPdL origin of
 * the active bar, the interaction hint and the counts of the view.
 */
export function ChartStrip({
	pinned,
	origin,
	markers,
	candles,
	onUnpin,
}: {
	pinned: string | null;
	origin: string | null;
	markers: number;
	candles: number;
	onUnpin: () => void;
}) {
	return (
		<div
			data-slot="chart-strip"
			className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-raised px-3 py-1.5 text-xs"
		>
			<div className="flex min-w-0 flex-wrap items-center gap-2">
				<span className="font-medium text-muted-foreground">Price + detection lanes</span>
				{pinned ? (
					<span
						data-slot="pinned-pill"
						className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 py-0.5 pr-0.5 pl-2 font-mono text-[11px] tabular-nums"
					>
						<PinIcon aria-hidden className="size-3" />
						Pinned: {pinned}
						<button
							type="button"
							aria-label="Unpin the bar"
							onClick={onUnpin}
							className="inline-flex size-5 items-center justify-center rounded-full outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
						>
							<XIcon aria-hidden className="size-3" />
						</button>
					</span>
				) : null}
				{origin ? (
					<span
						data-slot="origin-pill"
						className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums"
					>
						<LinkIcon aria-hidden className="size-3" />
						Origin: {origin}
					</span>
				) : null}
			</div>
			<div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
				<span className="hidden sm:inline">
					Scroll to zoom · drag to pan · click a bar to pin · [ ] step markers ·
					double-click resets
				</span>
				<span className="font-mono tabular-nums">
					{markers} markers · {candles} candles
				</span>
			</div>
		</div>
	);
}
