'use client';

import { XIcon } from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PAGE_SIZE_OPTIONS } from '@/config/paging';
import { isTradingDay, type TradingDay } from '@/lib/trading-day';

interface HistoryToolbarProps {
	q: string;
	from: TradingDay | null;
	to: TradingDay | null;
	limit: number;
	onChange: (next: {
		q?: string;
		from?: TradingDay | null;
		to?: TradingDay | null;
		limit?: number;
	}) => void;
}

function DayField({
	id,
	label,
	value,
	onChange,
}: {
	id: string;
	label: string;
	value: TradingDay | null;
	onChange: (value: TradingDay | null) => void;
}) {
	return (
		<div className="flex items-center gap-2">
			<label htmlFor={id} className="text-xs text-muted-foreground">
				{label}
			</label>
			<Input
				id={id}
				type="date"
				value={value ?? ''}
				onChange={(event) => {
					const next = event.target.value;
					if (next === '') onChange(null);
					else if (isTradingDay(next)) onChange(next);
				}}
				className="h-9 w-40 font-mono tabular-nums"
			/>
		</div>
	);
}

/** Search, trading-day range (inclusive, D = [D-1 17:00Z, D 17:00Z)) and rows per page. */
export function HistoryToolbar({ q, from, to, limit, onChange }: HistoryToolbarProps) {
	const filtered = q !== '' || from !== null || to !== null;
	return (
		<div className="flex flex-wrap items-center gap-3">
			<DataTableSearchInput
				value={q}
				onChange={(value) => onChange({ q: value })}
				label="Search rows"
				placeholder="Search time, MR, action..."
			/>
			<DayField
				id="single-story-from"
				label="Trading day from"
				value={from}
				onChange={(value) => onChange({ from: value })}
			/>
			<DayField
				id="single-story-to"
				label="to"
				value={to}
				onChange={(value) => onChange({ to: value })}
			/>
			<ToggleGroup
				aria-label="Rows per page"
				value={[String(limit)]}
				onValueChange={(values) => {
					const next = Number(values[0]);
					if (PAGE_SIZE_OPTIONS.some((option) => option === next))
						onChange({ limit: next });
				}}
			>
				{PAGE_SIZE_OPTIONS.map((option) => (
					<ToggleGroupItem key={option} value={String(option)} className="font-mono">
						{option}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{filtered ? (
				<Button variant="ghost" onClick={() => onChange({ q: '', from: null, to: null })}>
					<XIcon data-icon="inline-start" />
					Clear filters
				</Button>
			) : null}
		</div>
	);
}
