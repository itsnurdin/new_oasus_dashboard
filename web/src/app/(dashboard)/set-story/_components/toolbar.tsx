'use client';

import {
	ChevronsDownUpIcon,
	ChevronsUpDownIcon,
	DownloadIcon,
	FilterIcon,
	LayersIcon,
	XIcon,
} from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table/search-input';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ChartId } from '@/config/charts';
import { STATUS_CLASS_LABEL, type StatusClass } from '@/lib/status-class';
import { STATUS_CLASSES } from '../_lib/filters';
import { CHART_FILTER_VALUES } from '../search-params';

/** Search (debounced 300 ms), status-class and chart filters, expand/collapse all, CSV export. */
interface SstToolbarProps {
	q: string;
	statuses: readonly StatusClass[];
	chart: ChartId | 'all';
	shown: number;
	total: number;
	allOpen: boolean;
	onSearch: (q: string) => void;
	onStatuses: (statuses: StatusClass[]) => void;
	onChart: (chart: ChartId | 'all') => void;
	onToggleAll: () => void;
	onReset: () => void;
	onExport: () => void;
}

function toggled(list: readonly StatusClass[], value: StatusClass, on: boolean): StatusClass[] {
	const next = on ? [...list, value] : list.filter((entry) => entry !== value);
	return STATUS_CLASSES.filter((entry) => next.includes(entry));
}

export function SstToolbar(props: SstToolbarProps) {
	const { q, statuses, chart, shown, total, allOpen } = props;
	const filtered = q !== '' || statuses.length > 0 || chart !== 'all';
	return (
		<div data-slot="set-story-toolbar" className="flex flex-wrap items-center gap-2">
			<DataTableSearchInput
				value={q}
				onChange={props.onSearch}
				label="Search story action, status or glossary"
				placeholder="Search action, status, glossary"
			/>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button variant="outline" />}>
					<FilterIcon data-icon="inline-start" />
					Status{statuses.length > 0 ? ` (${statuses.length})` : ''}
				</DropdownMenuTrigger>
				<DropdownMenuContent className="w-56">
					<DropdownMenuGroup>
						<DropdownMenuLabel>Status class</DropdownMenuLabel>
						{STATUS_CLASSES.map((statusClass) => (
							<DropdownMenuCheckboxItem
								key={statusClass}
								checked={statuses.includes(statusClass)}
								onCheckedChange={(on) =>
									props.onStatuses(toggled(statuses, statusClass, on))
								}
								className="font-mono"
							>
								{STATUS_CLASS_LABEL[statusClass]}
							</DropdownMenuCheckboxItem>
						))}
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
			<DropdownMenu>
				<DropdownMenuTrigger render={<Button variant="outline" />}>
					<LayersIcon data-icon="inline-start" />
					<span className="font-mono">{chart === 'all' ? 'All charts' : chart}</span>
				</DropdownMenuTrigger>
				<DropdownMenuContent className="w-48">
					<DropdownMenuGroup>
						<DropdownMenuLabel>Chart</DropdownMenuLabel>
						<DropdownMenuRadioGroup
							value={chart}
							onValueChange={(value) => props.onChart(value as ChartId | 'all')}
						>
							{CHART_FILTER_VALUES.map((value) => (
								<DropdownMenuRadioItem
									key={value}
									value={value}
									className="font-mono"
								>
									{value === 'all' ? 'All charts' : value}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
			{filtered ? (
				<Button variant="ghost" onClick={props.onReset}>
					<XIcon data-icon="inline-start" />
					Reset
				</Button>
			) : null}
			<span
				className="font-mono text-xs text-muted-foreground tabular-nums"
				aria-live="polite"
			>
				{shown} of {total} records
			</span>
			<span className="ml-auto flex items-center gap-2">
				<Button variant="outline" onClick={props.onToggleAll}>
					{allOpen ? (
						<ChevronsDownUpIcon data-icon="inline-start" />
					) : (
						<ChevronsUpDownIcon data-icon="inline-start" />
					)}
					{allOpen ? 'Collapse all' : 'Expand all'}
				</Button>
				<Button variant="outline" onClick={props.onExport} disabled={shown === 0}>
					<DownloadIcon data-icon="inline-start" />
					Export CSV
				</Button>
			</span>
		</div>
	);
}
