'use client';

import { DownloadIcon } from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isTradingDay } from '@/lib/trading-day';

interface PipelineToolbarProps {
	from: string;
	to: string;
	q: string;
	onRangeChange: (next: { from?: string; to?: string }) => void;
	onSearchChange: (q: string) => void;
	onExport: () => void;
	exportDisabled: boolean;
}

function DateField({
	id,
	label,
	value,
	onChange,
}: {
	id: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<div className="flex items-center gap-2">
			<label htmlFor={id} className="text-xs text-muted-foreground">
				{label}
			</label>
			<Input
				id={id}
				type="date"
				value={value}
				onChange={(event) => {
					if (isTradingDay(event.target.value)) onChange(event.target.value);
				}}
				className="h-9 w-40 font-mono tabular-nums"
			/>
		</div>
	);
}

/** Date range (calendar dates, inclusive), search across every column, CSV export. */
export function PipelineToolbar({
	from,
	to,
	q,
	onRangeChange,
	onSearchChange,
	onExport,
	exportDisabled,
}: PipelineToolbarProps) {
	return (
		<div className="flex flex-wrap items-center gap-3">
			<DateField
				id="pipeline-from"
				label="From"
				value={from}
				onChange={(value) => onRangeChange({ from: value })}
			/>
			<DateField
				id="pipeline-to"
				label="To"
				value={to}
				onChange={(value) => onRangeChange({ to: value })}
			/>
			<DataTableSearchInput
				value={q}
				onChange={onSearchChange}
				label="Search pipeline rows"
				placeholder="Search every column..."
			/>
			<Button variant="outline" onClick={onExport} disabled={exportDisabled}>
				<DownloadIcon data-icon="inline-start" />
				Export CSV
			</Button>
		</div>
	);
}
