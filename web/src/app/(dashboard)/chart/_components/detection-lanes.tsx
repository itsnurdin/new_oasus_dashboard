import {
	PAIR_BORDER_CLASS,
	PAIR_DOT_CLASS,
	PAIR_HEAD_CLASS,
} from '@/components/pair-filter/pair-style';
import type { ChartId } from '@/config/charts';
import { cn } from '@/lib/utils';
import type { FamilyTone } from '../_lib/cycle-family';
import type { CyclePill, DensityMark } from '../_lib/lane-layout';

/**
 * The two detection lanes under the candles (D28), drawn as a DOM overlay on top of two empty
 * lightweight-charts panes, so the crosshair, the zoom and the click keep working through them
 * (the overlay takes no pointer events). Visual only (`aria-hidden`): the marker table and the
 * inspector carry the same records for assistive technology. Colours are the pair identity tokens
 * (D21); the event family changes only the pill border (dashed TpPdL anchor, plain MR, bold MC end).
 */
export interface LaneBox {
	readonly top: number;
	readonly left: number;
	readonly width: number;
	readonly height: number;
}

const ROW_HEIGHT = 20;
const LANE_TITLE =
	'pointer-events-none absolute top-0.5 left-1.5 rounded-sm bg-card/90 px-1 text-[10px] font-semibold text-muted-foreground';

const TONE_CLASS: Readonly<Record<FamilyTone, string>> = {
	anchor: 'border border-dashed',
	mr: 'border',
	end: 'border-2 font-semibold',
};

export function CycleLane({
	box,
	pills,
	chart,
	active,
	title,
}: {
	box: LaneBox;
	pills: readonly CyclePill[];
	chart: ChartId;
	/** Bars to lift (the hovered / pinned bar and its TpPdL origin). */
	active: ReadonlySet<number>;
	title: string;
}) {
	return (
		<div
			aria-hidden
			data-slot="cycle-lane"
			className="pointer-events-none absolute z-10 overflow-hidden"
			style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
		>
			<span className={LANE_TITLE}>{title}</span>
			{pills.map((pill) => (
				<span
					key={pill.time}
					data-slot="cycle-pill"
					data-compact={pill.compact || undefined}
					className={cn(
						'absolute flex -translate-x-1/2 items-center justify-center rounded-sm font-mono text-[10.5px] leading-none whitespace-nowrap text-foreground',
						PAIR_BORDER_CLASS[chart],
						pill.compact
							? cn('size-2 rounded-full', PAIR_DOT_CLASS[chart])
							: 'h-4.5 px-1.5',
						!pill.compact && TONE_CLASS[pill.tone],
						!pill.compact &&
							(active.has(pill.time)
								? 'bg-card shadow-sm ring-2 ring-primary'
								: PAIR_HEAD_CLASS[chart]),
					)}
					style={{
						left: pill.x,
						top: 18 + pill.row * ROW_HEIGHT + (pill.compact ? 5 : 0),
					}}
				>
					{pill.compact ? null : pill.text}
				</span>
			))}
		</div>
	);
}

function Count({ value, round, className }: { value: number; round: boolean; className: string }) {
	return value > 1 ? (
		<span
			className={cn(
				'flex h-3.5 min-w-3.5 items-center justify-center border px-0.5 font-mono text-[9.5px] leading-none font-semibold text-foreground',
				round ? 'rounded-full' : 'rounded-[2px]',
				className,
			)}
		>
			{value}
		</span>
	) : (
		<span className={cn('size-2.5', round ? 'rounded-full' : 'rounded-xs', className)} />
	);
}

export function DensityLane({
	box,
	marks,
	chart,
	greyTint,
}: {
	box: LaneBox;
	marks: readonly DensityMark[];
	chart: ChartId;
	greyTint: boolean;
}) {
	const pairFill = (count: number) =>
		count > 1 ? cn(PAIR_BORDER_CLASS[chart], PAIR_HEAD_CLASS[chart]) : PAIR_DOT_CLASS[chart];
	return (
		<div
			aria-hidden
			data-slot="density-lane"
			className="pointer-events-none absolute z-10 overflow-hidden"
			style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
		>
			<span className={LANE_TITLE}>SST ● · PIPE ■</span>
			{marks.map((mark) => (
				<div
					key={mark.time}
					className="absolute flex -translate-x-1/2 flex-col items-center gap-1"
					style={{ left: mark.x, top: 16 }}
				>
					{mark.sst > 0 ? (
						<Count value={mark.sst} round className={pairFill(mark.sst)} />
					) : (
						<span className="size-2.5" />
					)}
					{mark.pipe > 0 ? (
						<Count
							value={mark.pipe}
							round={false}
							className={
								greyTint && mark.pipeGrey
									? mark.pipe > 1
										? 'border-not-in-prezone bg-not-in-prezone/15'
										: 'bg-not-in-prezone'
									: pairFill(mark.pipe)
							}
						/>
					) : null}
				</div>
			))}
		</div>
	);
}

/** Full-height lines over the plot: the pinned bar (primary = selection) and the TpPdL origin (dashed). */
export function BarLines({
	top,
	height,
	pinnedX,
	originX,
}: {
	top: number;
	height: number;
	pinnedX: number | null;
	originX: number | null;
}) {
	return (
		<>
			{originX !== null ? (
				<span
					aria-hidden
					data-slot="origin-line"
					className="pointer-events-none absolute z-10 w-0 border-l border-dashed border-foreground/50"
					style={{ left: originX, top, height }}
				/>
			) : null}
			{pinnedX !== null ? (
				<span
					aria-hidden
					data-slot="pinned-line"
					className="pointer-events-none absolute z-10 w-px bg-primary"
					style={{ left: pinnedX, top, height }}
				/>
			) : null}
		</>
	);
}

/**
 * The TpPdL link inside the Cycle lane: a dashed bridge from the origin bar to the active bar with
 * the badge `TpPdL #n · HH:MM ET`. An origin left or right of the view is drawn at that edge with an
 * arrow, never at a wrong time.
 */
export function OriginBridge({
	box,
	fromX,
	toX,
	label,
}: {
	box: LaneBox;
	fromX: number;
	toX: number;
	label: string;
}) {
	const clamp = (x: number) => Math.min(Math.max(x, 0), box.width);
	const left = clamp(Math.min(fromX, toX));
	const right = clamp(Math.max(fromX, toX));
	const arrow = fromX < 0 ? '← ' : fromX > box.width ? '→ ' : '';
	return (
		<div
			aria-hidden
			data-slot="origin-bridge"
			className="pointer-events-none absolute z-10"
			style={{ top: box.top + 9, left: box.left, width: box.width, height: 1 }}
		>
			<span
				className="absolute top-0 h-0 border-t border-dashed border-foreground/60"
				style={{ left, width: Math.max(right - left, 1) }}
			/>
			<span
				className="absolute -top-2 -translate-x-1/2 rounded-full border border-border bg-card px-1.5 font-mono text-[10px] leading-4 whitespace-nowrap text-foreground shadow-xs"
				style={{
					left: Math.min(Math.max((left + right) / 2, 70), Math.max(box.width - 70, 70)),
				}}
			>
				{arrow}
				{label}
			</span>
		</div>
	);
}
