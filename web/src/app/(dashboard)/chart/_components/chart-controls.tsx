'use client';

import { MinusIcon, MousePointer2Icon, Trash2Icon, TrendingUpIcon } from 'lucide-react';
import type { ChartIndicators, ChartTool } from '@/components/chart-canvas/chart-canvas';
import { cn } from '@/lib/utils';
import { Segmented } from '../../set-story/_components/segmented';
import { CHART_TIMEFRAMES, type ChartTimeframeParam } from '../search-params';

const TF_OPTIONS = CHART_TIMEFRAMES.map((value) => ({ value, label: value }));

const TOGGLE =
	'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11';

function Toggle({
	label,
	on,
	disabled,
	title,
	onClick,
}: {
	label: string;
	on: boolean;
	disabled?: boolean;
	title?: string;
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
				TOGGLE,
				on
					? 'border-primary bg-primary/15 font-semibold'
					: 'border-border bg-card text-muted-foreground',
			)}
		>
			<span
				aria-hidden
				className={cn('size-2 rounded-full border border-current', on && 'bg-current')}
			/>
			<span className={cn(!on && 'line-through')}>{label}</span>
		</button>
	);
}

/** Timeframe, indicators and marker toggles. The price toggles are disabled while there is no price series. */
export function ChartControls({
	timeframe,
	onTimeframe,
	indicators,
	onIndicator,
	hasPrice,
	onFit,
}: {
	timeframe: ChartTimeframeParam;
	onTimeframe: (value: ChartTimeframeParam) => void;
	indicators: ChartIndicators;
	onIndicator: (key: keyof ChartIndicators) => void;
	hasPrice: boolean;
	onFit: () => void;
}) {
	const needsPrice = hasPrice ? undefined : 'Needs a price series (not available in API v1)';
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<Segmented
				label="Timeframe"
				value={timeframe}
				options={TF_OPTIONS}
				onChange={onTimeframe}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<Toggle
					label="MA 20"
					on={indicators.ma}
					disabled={!hasPrice}
					title={needsPrice}
					onClick={() => onIndicator('ma')}
				/>
				<Toggle
					label="EMA 50"
					on={indicators.ema}
					disabled={!hasPrice}
					title={needsPrice}
					onClick={() => onIndicator('ema')}
				/>
				<Toggle
					label="Volume"
					on={indicators.volume}
					disabled={!hasPrice}
					title={needsPrice}
					onClick={() => onIndicator('volume')}
				/>
				<Toggle
					label="SST markers"
					on={indicators.sst}
					onClick={() => onIndicator('sst')}
				/>
				<Toggle
					label="PIPE markers"
					on={indicators.pipe}
					onClick={() => onIndicator('pipe')}
				/>
				<button
					type="button"
					onClick={onFit}
					className={cn(TOGGLE, 'border-border bg-card')}
				>
					Reset zoom
				</button>
			</div>
		</div>
	);
}

const TOOLS = [
	{ value: 'cursor', label: 'Cursor', Icon: MousePointer2Icon },
	{ value: 'trend', label: 'Trend line', Icon: TrendingUpIcon },
	{ value: 'hline', label: 'Horizontal line', Icon: MinusIcon },
] as const;

/** Drawing tools: an opaque toolbar over the chart (no blur over data). */
export function DrawBar({
	tool,
	onTool,
	onClear,
	enabled,
	className,
}: {
	tool: ChartTool;
	onTool: (tool: ChartTool) => void;
	onClear: () => void;
	enabled: boolean;
	className?: string;
}) {
	const button =
		'grid size-8 place-items-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:size-11';
	return (
		<div
			role="toolbar"
			aria-label="Drawing tools"
			className={cn(
				'absolute z-20 flex flex-col gap-1 rounded-lg border border-border bg-card p-1',
				className,
			)}
		>
			{TOOLS.map(({ value, label, Icon }) => (
				<button
					key={value}
					type="button"
					aria-label={label}
					title={
						enabled || value === 'cursor' ? label : `${label} (needs a price series)`
					}
					aria-pressed={tool === value}
					disabled={!enabled && value !== 'cursor'}
					onClick={() => onTool(value)}
					className={cn(button, tool === value && 'bg-primary/15 text-foreground')}
				>
					<Icon aria-hidden className="size-4" />
				</button>
			))}
			<button
				type="button"
				aria-label="Clear drawings"
				title="Clear drawings"
				onClick={onClear}
				className={button}
			>
				<Trash2Icon aria-hidden className="size-4" />
			</button>
		</div>
	);
}
