'use client';

import { Maximize2Icon } from 'lucide-react';
import { Segmented } from '@/components/segmented/segmented';
import type { ChartId } from '@/config/charts';
import { cn } from '@/lib/utils';
import { CANDLE_TIMEFRAMES, type CandleTimeframe } from '@/schemas/pairs';
import type { PairCandle } from '@/types/pairs';
import type { FamilyOption } from '../_lib/cycle-family';
import { spreadText } from '../_lib/spread';
import { TF_LABEL } from '../_lib/timeframe';
import { LegendToggle } from './chart-legend';

const TF_OPTIONS = CANDLE_TIMEFRAMES.map((tf) => ({ value: String(tf), label: TF_LABEL[tf] }));

const CONTROL =
	'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11';

export interface ChartLayers {
	readonly volume: boolean;
	readonly sst: boolean;
	readonly pipe: boolean;
	readonly cycle: boolean;
}

export interface LayerCountsShown {
	readonly sst: number;
	readonly pipe: number;
	readonly cycle: number;
}

function LayerPill({
	label,
	count,
	on,
	disabled,
	title,
	round,
	onClick,
}: {
	label: string;
	count?: number;
	on: boolean;
	disabled?: boolean;
	title?: string;
	round: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			disabled={disabled}
			title={title}
			onClick={onClick}
			className={cn(
				CONTROL,
				on
					? 'border-primary bg-primary/15 font-semibold text-foreground'
					: 'border-border bg-card text-muted-foreground',
			)}
		>
			<span
				aria-hidden
				className={cn(
					'size-2 border border-current',
					round ? 'rounded-full' : 'rounded-xs',
					on && 'bg-current',
				)}
			/>
			<span className={cn(!on && 'line-through')}>{label}</span>
			{count === undefined ? null : (
				<span className="rounded-sm border border-border bg-card px-1 font-mono text-[11px] font-normal tabular-nums">
					{count}
				</span>
			)}
		</button>
	);
}

/**
 * The live OHLCV readout: the hovered bar, else the pinned bar, else the last candle. A missing
 * volume (MT5 feeds) reads '—', never 0; the spread is MT5 points (D29), Polygon says it has none;
 * a bar without a candle says so.
 */
export function OhlcReadout({
	chart,
	stamp,
	candle,
}: {
	chart: ChartId;
	stamp: string | null;
	candle: PairCandle | null;
}) {
	const rising = candle ? candle.close >= candle.open : true;
	return (
		<p
			data-slot="ohlc-readout"
			className="m-0 flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md border border-border bg-raised px-2.5 py-1 font-mono text-[11px] tabular-nums"
		>
			<span className="text-muted-foreground">{stamp ?? '—'}</span>
			{candle ? (
				<>
					<span>
						<span className="text-muted-foreground">O</span> {candle.open}
					</span>
					<span>
						<span className="text-muted-foreground">H</span> {candle.high}
					</span>
					<span>
						<span className="text-muted-foreground">L</span> {candle.low}
					</span>
					<span>
						<span className="text-muted-foreground">C</span>{' '}
						<span
							className={cn(
								'font-semibold',
								rising ? 'text-success' : 'text-destructive',
							)}
						>
							{candle.close}
						</span>
					</span>
					<span>
						<span className="text-muted-foreground">Vol</span> {candle.volume ?? '—'}
					</span>
					<span>
						<span className="text-muted-foreground">Spread</span>{' '}
						{spreadText(chart, candle.spread)}
					</span>
				</>
			) : (
				<span className="text-muted-foreground">no candle in this bar</span>
			)}
		</p>
	);
}

/**
 * Toolbar of the Chart workbench (D28): candle size (`?tf`), the live OHLCV readout, the layer
 * pills with their record counts, the Cycle family filter (`?cycle`), the zoom reset and the legend
 * toggle (the legend is hidden by default). Volume needs candles.
 */
export function ChartControls({
	timeframe,
	onTimeframe,
	show,
	counts,
	onToggle,
	hasPrice,
	onFit,
	families,
	family,
	onFamily,
	readout,
}: {
	timeframe: CandleTimeframe;
	onTimeframe: (value: CandleTimeframe) => void;
	show: ChartLayers;
	counts: LayerCountsShown;
	onToggle: (key: keyof ChartLayers) => void;
	hasPrice: boolean;
	onFit: () => void;
	families: readonly FamilyOption[];
	family: string;
	onFamily: (value: string) => void;
	readout: React.ReactNode;
}) {
	return (
		<div
			data-slot="chart-toolbar"
			className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2"
		>
			<div className="flex min-w-0 flex-wrap items-center gap-2">
				<Segmented
					label="Candle size"
					value={String(timeframe)}
					options={TF_OPTIONS}
					onChange={(value) => onTimeframe(Number(value) as CandleTimeframe)}
				/>
				{readout}
			</div>
			<div className="flex flex-wrap items-center gap-1.5">
				<LayerPill
					label="Volume"
					on={show.volume}
					round
					disabled={!hasPrice}
					title={hasPrice ? undefined : 'Needs candles in this range'}
					onClick={() => onToggle('volume')}
				/>
				<LayerPill
					label="SST"
					count={counts.sst}
					on={show.sst}
					round
					onClick={() => onToggle('sst')}
				/>
				<LayerPill
					label="PIPE"
					count={counts.pipe}
					on={show.pipe}
					round={false}
					onClick={() => onToggle('pipe')}
				/>
				<LayerPill
					label="Cycle"
					count={counts.cycle}
					on={show.cycle}
					round={false}
					onClick={() => onToggle('cycle')}
				/>
				<label className="sr-only" htmlFor="cycle-family-filter">
					Cycle event type
				</label>
				<select
					id="cycle-family-filter"
					value={family}
					onChange={(event) => onFamily(event.target.value)}
					disabled={!show.cycle}
					className={cn(CONTROL, 'border-border bg-card pr-2 text-foreground')}
				>
					{families.map((option) => (
						<option key={option.value} value={option.value}>
							{option.label} ({option.count})
						</option>
					))}
				</select>
				<button
					type="button"
					onClick={onFit}
					disabled={!hasPrice}
					className={cn(CONTROL, 'border-border bg-card text-foreground')}
				>
					<Maximize2Icon aria-hidden className="size-3.5" />
					Reset zoom
				</button>
				<LegendToggle />
			</div>
		</div>
	);
}
