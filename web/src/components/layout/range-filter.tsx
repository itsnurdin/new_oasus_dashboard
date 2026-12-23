'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { isTradingDay } from '@/lib/trading-day';
import {
	canShift,
	fullRange,
	normalizeRange,
	rangeLabel,
	shiftRange,
	type TradingBounds,
	type TradingRange,
} from '@/lib/trading-range';

interface TradingRangeFilterProps {
	range: TradingRange;
	/** Data bounds; while unknown (lookup loading) the controls are disabled. */
	bounds: TradingBounds | undefined;
	onChange: (next: TradingRange) => void;
	/** Zone whose day names the label shows (default Zone 1). */
	zone?: string | null;
}

function DayField({
	id,
	label,
	value,
	onPick,
	bounds,
}: {
	id: string;
	label: string;
	value: string;
	onPick: (day: string) => void;
	bounds: TradingBounds | undefined;
}) {
	return (
		<div className="flex items-center gap-1.5">
			<label htmlFor={id} className="text-xs text-muted-foreground">
				{label}
			</label>
			<Input
				id={id}
				type="date"
				value={value}
				min={bounds?.min}
				max={bounds?.max}
				disabled={!bounds}
				onChange={(event) => {
					if (isTradingDay(event.target.value)) onPick(event.target.value);
				}}
				className="h-8 w-36 font-mono tabular-nums"
			/>
		</div>
	);
}

/**
 * Trading-day range (top right of the page head). Dates are trading days D, named as in the zone
 * ("7-8 Sep", Zone 3 "8 Sep"). Prev / Next shift by the range length and are disabled at the data bounds.
 */
export function TradingRangeFilter({
	range,
	bounds: knownBounds,
	onChange,
	zone,
}: TradingRangeFilterProps) {
	// Bounds can already sit in the client query cache while the server HTML was built without
	// them. Ignore them until hydration is done so both renders agree.
	const hydrated = useIsHydrated();
	const bounds = hydrated ? knownBounds : undefined;
	const prevDisabled = !bounds || !canShift(range, -1, bounds);
	const nextDisabled = !bounds || !canShift(range, 1, bounds);
	const commit = (next: TradingRange) => onChange(bounds ? normalizeRange(next, bounds) : next);

	return (
		<fieldset
			data-slot="range-filter"
			className="m-0 flex min-w-0 flex-wrap items-center justify-end gap-2 border-0 p-0"
		>
			<legend className="sr-only">Trading day range</legend>
			<Button
				variant="outline"
				size="icon"
				aria-label="Previous range"
				disabled={prevDisabled}
				onClick={() => bounds && onChange(shiftRange(range, -1, bounds))}
			>
				<ChevronLeftIcon aria-hidden />
			</Button>
			<span
				className="min-w-24 text-center font-mono text-sm font-semibold tabular-nums"
				title={`${range.start} to ${range.end} (trading days, ET)`}
			>
				{rangeLabel(range, zone)}
			</span>
			<Button
				variant="outline"
				size="icon"
				aria-label="Next range"
				disabled={nextDisabled}
				onClick={() => bounds && onChange(shiftRange(range, 1, bounds))}
			>
				<ChevronRightIcon aria-hidden />
			</Button>
			<DayField
				id="range-start"
				label="Start day"
				value={range.start}
				bounds={bounds}
				onPick={(start) => commit({ start, end: range.end })}
			/>
			<DayField
				id="range-end"
				label="End day"
				value={range.end}
				bounds={bounds}
				onPick={(end) => commit({ start: range.start, end })}
			/>
			<Button
				variant="outline"
				disabled={!bounds}
				onClick={() => bounds && onChange(fullRange(range, bounds))}
			>
				Full Month
			</Button>
		</fieldset>
	);
}
