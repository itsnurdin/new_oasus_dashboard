'use client';

import { ChevronDownIcon } from 'lucide-react';
import { useMemo } from 'react';
import { ChartBadge } from '@/components/chart-badge';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/services/sst/types';
import { groupByMinute } from '../_lib/group-by-minute';
import { SstRow } from './sst-row';

/**
 * One chart card. Header: chart identity, record count, latest non-None status, collapse toggle.
 * Body: one row per UTC minute with one sub-row per record. A chart without records is never
 * omitted: it shows a hatched "No data for 7-8 Sep" strip.
 */
const COLUMNS = [
	'Story action',
	'Type',
	'Detection zone',
	'Status',
	'Pips',
	'AQ',
	'AQ type',
	'Action',
	'Glossary',
] as const;

/** Keyboard users must reach the horizontal scroll of a wide table (axe scrollable-region-focusable). */
const FOCUSABLE_SCROLL_REGION = { tabIndex: 0 } as const;

interface SetStoryChartGroupProps {
	entry: SetStoryChart;
	records: readonly SstRecord[];
	day: string;
	dayLabel: string;
	zone: string;
	open: boolean;
	filtered: boolean;
	onOpenChange: (open: boolean) => void;
}

function countText(shown: number, total: number, filtered: boolean): string {
	const noun = total === 1 ? 'record' : 'records';
	return filtered ? `${shown} of ${total} ${noun}` : `${total} ${noun}`;
}

export function SetStoryChartGroup({
	entry,
	records,
	day,
	dayLabel,
	zone,
	open,
	filtered,
	onOpenChange,
}: SetStoryChartGroupProps) {
	const rows = useMemo(() => groupByMinute(records), [records]);
	const chartLabel = entry.chart?.id ?? entry.pair;
	const bodyId = `set-story-${entry.key.replace(/[^\w-]/g, '-')}`;

	return (
		<section
			data-slot="set-story-chart"
			data-chart={chartLabel}
			aria-label={`${chartLabel} · ${dayLabel}`}
			className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs"
		>
			<header className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
				<ChartBadge chart={entry.chart} pair={entry.pair} showVenue />
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					{countText(records.length, entry.records.length, filtered)}
				</span>
				<span className="ml-auto flex items-center gap-2">
					<span className="text-xs text-muted-foreground">Latest status</span>
					<StatusBadge status={entry.latestStatus} />
					<Button
						variant="ghost"
						size="icon-sm"
						aria-expanded={open}
						aria-controls={bodyId}
						aria-label={`${open ? 'Collapse' : 'Expand'} ${chartLabel}`}
						onClick={() => onOpenChange(!open)}
					>
						<ChevronDownIcon
							className={cn('transition-transform', !open && '-rotate-90')}
						/>
					</Button>
				</span>
			</header>
			<div id={bodyId} hidden={!open} className="border-t border-border/60">
				{entry.records.length === 0 ? (
					<div className="hatch flex flex-col gap-1 px-4 py-5">
						<p className="text-sm font-semibold text-foreground">
							No data for {dayLabel}
						</p>
						<p className="font-mono text-xs text-muted-foreground">
							{chartLabel} · {entry.pair} · {day} · {zone}
						</p>
					</div>
				) : records.length === 0 ? (
					<EmptyState
						kind="search"
						size="compact"
						title="No records match the filters"
						description={`${entry.records.length} records of ${chartLabel} on ${dayLabel} are hidden by the search or status filter.`}
					/>
				) : (
					<section
						aria-label={`${chartLabel} records, scrollable`}
						{...FOCUSABLE_SCROLL_REGION}
						className="relative w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
					>
						<table className="w-full border-collapse text-xs">
							<caption className="sr-only">
								{chartLabel} Set Story records on {dayLabel} ({day}), UTC
							</caption>
							<TableHeader>
								<TableRow>
									<TableHead scope="col">UTC minute</TableHead>
									{COLUMNS.map((column) => (
										<TableHead key={column} scope="col">
											{column}
										</TableHead>
									))}
								</TableRow>
							</TableHeader>
							{rows.map((row) => (
								<SstRow
									key={row.key}
									row={row}
									chartLabel={chartLabel}
									dayLabel={dayLabel}
								/>
							))}
						</table>
					</section>
				)}
			</div>
		</section>
	);
}
