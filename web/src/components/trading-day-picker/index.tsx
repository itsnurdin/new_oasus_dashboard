'use client';

import { CalendarDaysIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button-variants';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import { cn } from '@/lib/utils';

/**
 * Combobox of the available trading days (cmdk in a popover). Each option reads
 * "7-8 Sep · 2026-09-08"; typing filters by label or ISO date. Only listed days are selectable;
 * a URL day outside the list still shows in the trigger (the page then says "No data").
 */
export interface TradingDayPickerOption {
	readonly day: TradingDay;
	readonly label: string;
}

interface TradingDayPickerProps {
	options: readonly TradingDayPickerOption[];
	value: TradingDay | undefined;
	onChange: (day: TradingDay) => void;
	/** Zone whose day names the trigger shows (default Zone 1); the options carry their own labels. */
	zone?: string | null;
	disabled?: boolean;
	className?: string;
}

export function tradingDayText(day: TradingDay, zone?: string | null): string {
	return `${labelOf(day, zone)} · ${day}`;
}

export function TradingDayPicker({
	options,
	value,
	onChange,
	zone,
	disabled = false,
	className,
}: TradingDayPickerProps) {
	const [open, setOpen] = useState(false);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				disabled={disabled}
				aria-label={
					value ? `Trading day ${tradingDayText(value, zone)}` : 'Choose a trading day'
				}
				data-slot="trading-day-picker"
				className={cn(
					buttonVariants({ variant: 'outline' }),
					'h-9 min-w-52 justify-between font-mono',
					className,
				)}
			>
				<span className="inline-flex items-center gap-2">
					<CalendarDaysIcon aria-hidden className="text-muted-foreground" />
					{value ? tradingDayText(value, zone) : 'Trading day'}
				</span>
				<ChevronsUpDownIcon aria-hidden className="text-muted-foreground" />
			</PopoverTrigger>
			<PopoverContent className="w-72 p-0" align="start">
				<Command loop>
					<CommandInput
						placeholder="7-8 Sep or 2026-09-08"
						aria-label="Filter trading days"
					/>
					<CommandList>
						<CommandEmpty>No trading day matches.</CommandEmpty>
						<CommandGroup heading="Trading days (ET)">
							{options.map((option) => (
								<CommandItem
									key={option.day}
									value={`${option.label} ${option.day}`}
									data-checked={option.day === value}
									onSelect={() => {
										onChange(option.day);
										setOpen(false);
									}}
									className="font-mono"
								>
									{option.label} · {option.day}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
