'use client';

import { Segmented } from '@/components/segmented/segmented';
import { cn } from '@/lib/utils';
import { CANDLE_TIMEFRAMES, type CandleTimeframe } from '@/schemas/pairs';
import { TF_LABEL } from '../_lib/timeframe';

const TF_OPTIONS = CANDLE_TIMEFRAMES.map((tf) => ({ value: String(tf), label: TF_LABEL[tf] }));

const TOGGLE =
	'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11';

export interface ChartLayers {
	readonly volume: boolean;
	readonly sst: boolean;
	readonly pipe: boolean;
	readonly cycle: boolean;
}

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

/** Candle size (written to `?tf`), layer toggles and the zoom reset. Volume needs candles. */
export function ChartControls({
	timeframe,
	onTimeframe,
	show,
	onToggle,
	hasPrice,
	onFit,
}: {
	timeframe: CandleTimeframe;
	onTimeframe: (value: CandleTimeframe) => void;
	show: ChartLayers;
	onToggle: (key: keyof ChartLayers) => void;
	hasPrice: boolean;
	onFit: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<Segmented
				label="Candle size"
				value={String(timeframe)}
				options={TF_OPTIONS}
				onChange={(value) => onTimeframe(Number(value) as CandleTimeframe)}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<Toggle
					label="Volume"
					on={show.volume}
					disabled={!hasPrice}
					title={hasPrice ? undefined : 'Needs candles in this range'}
					onClick={() => onToggle('volume')}
				/>
				<Toggle label="SST markers" on={show.sst} onClick={() => onToggle('sst')} />
				<Toggle label="PIPE markers" on={show.pipe} onClick={() => onToggle('pipe')} />
				<Toggle label="Cycle markers" on={show.cycle} onClick={() => onToggle('cycle')} />
				<button
					type="button"
					onClick={onFit}
					disabled={!hasPrice}
					className={cn(TOGGLE, 'border-border bg-card')}
				>
					Reset zoom
				</button>
			</div>
		</div>
	);
}
