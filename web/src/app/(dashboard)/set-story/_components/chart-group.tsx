'use client';

import { ChevronDownIcon } from 'lucide-react';
import { useMemo } from 'react';
import { ChartBadge } from '@/components/chart-badge';
import {
	LiveChartPillBadge,
	LiveProvisionalBadge,
} from '@/components/data-freshness/live-day-freshness';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { EmptyState } from '@/components/empty-state';
import { PAIR_HEAD_CLASS } from '@/components/pair-filter/pair-style';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { rangeGapOf } from '@/lib/data-gaps';
import type { LiveChartPill } from '@/lib/live-day-status';
import type { TradingDay } from '@/lib/trading-day';
import { cn } from '@/lib/utils';
import { groupByMinute } from '../_lib/group-by-minute';
import {
	type ChartSection,
	dateSeparatorLabel,
	type SortDir,
	type ViewLayout,
} from '../_lib/view-model';
import { OwnerPointerLines } from './owner-pointers';
import { RecordCards } from './record-cards';
import { SstRow } from './sst-row';
import { SST_COLUMN_COUNT, SstHeadRow } from './sst-subrow';

/**
 * One chart card (by-chart mode). Header: chart identity, record count, latest non-None status,
 * collapse toggle. A chart hidden by a filter is a collapsed header that keeps its record count; a
 * chart without records shows "No data for <chart> on <day>". Nothing is silently dropped.
 */
const COLUMN_COUNT = SST_COLUMN_COUNT;

/** Keyboard users must reach the horizontal scroll of a wide table (axe scrollable-region-focusable). */
const FOCUSABLE_SCROLL_REGION = { tabIndex: 0 } as const;

interface SetStoryChartGroupProps {
	section: ChartSection;
	day: string;
	dayLabel: string;
	zone: string;
	open: boolean;
	filtered: boolean;
	layout: ViewLayout;
	dir: SortDir;
	compact: boolean;
	/** `recap` = the darker surface of the Single Story recap table (Set Story keeps `detail`). */
	tone?: 'detail' | 'recap';
	/** Target of the pointer lines (D44); default = the Set Story page of the owner day. */
	ownerHref?: (day: TradingDay) => string;
	/** D54: mark of a live trading day that is not final (badge) and the chart's pill when its last cycle is not ok. */
	live?: LiveChartMark;
	onOpenChange: (open: boolean) => void;
}

export interface LiveChartMark {
	readonly pill: LiveChartPill | undefined;
}

function countText(shown: number, total: number, filtered: boolean): string {
	const noun = total === 1 ? 'record' : 'records';
	return filtered ? `${shown} of ${total} ${noun}` : `${total} ${noun}`;
}

export function HiddenChartHeader({ section, zone }: { section: ChartSection; zone?: string }) {
	const { entry, chartLabel, total, pointers } = section;
	return (
		<section
			data-slot="set-story-chart-hidden"
			data-chart={chartLabel}
			aria-label={`${chartLabel} hidden by filter`}
			className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-dashed border-border bg-card px-4 py-2"
		>
			<ChartBadge chart={entry.chart} pair={entry.pair} />
			<span className="font-mono text-xs text-muted-foreground">
				hidden by filter · {total} {total === 1 ? 'record' : 'records'}
			</span>
			{/* D44: the records that left this clock window stay reachable although the chart is hidden. */}
			{pointers.length > 0 ? (
				<div className="basis-full">
					<OwnerPointerLines pointers={pointers} zone={zone} />
				</div>
			) : null}
		</section>
	);
}

function TableBody({
	section,
	day,
	dayLabel,
	zone,
	dir,
	compact,
	tone = 'detail',
}: Pick<
	SetStoryChartGroupProps,
	'section' | 'day' | 'dayLabel' | 'zone' | 'dir' | 'compact' | 'tone'
>) {
	const minutes = useMemo(() => {
		const grouped = groupByMinute(
			section.rows.map((row) => row.record),
			zone,
		);
		return dir === 'asc' ? grouped : [...grouped].reverse();
	}, [section.rows, dir, zone]);
	const withDates = new Set(minutes.map((minute) => minute.date).filter(Boolean)).size > 1;
	let lastDate = '';
	return (
		<section
			aria-label={`${section.chartLabel} records, scrollable`}
			{...FOCUSABLE_SCROLL_REGION}
			className="relative w-full overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		>
			<table className="w-full border-collapse text-xs">
				<caption className="sr-only">
					{section.chartLabel} Set Story records on {dayLabel} ({day}), times in ET
				</caption>
				<SstHeadRow showChart={false} tone={tone} />
				{minutes.flatMap((minute) => {
					const separator =
						withDates && minute.date !== '' && minute.date !== lastDate
							? minute.date
							: null;
					if (minute.date !== '') lastDate = minute.date;
					return [
						separator ? (
							<tbody
								key={`sep-${separator}`}
								data-slot="sst-date-sep"
								data-date={separator}
							>
								<tr>
									<th
										scope="colgroup"
										colSpan={COLUMN_COUNT}
										className={cn(
											'px-4 py-1.5 text-left font-mono text-[11px] font-semibold text-muted-foreground',
											tone === 'recap' ? 'bg-recap-head' : 'bg-raised',
										)}
									>
										{dateSeparatorLabel(separator)}
									</th>
								</tr>
							</tbody>
						) : null,
						<SstRow
							key={minute.key}
							row={minute}
							chartLabel={section.chartLabel}
							day={day}
							zone={zone}
							compact={compact}
							tone={tone}
						/>,
					];
				})}
			</table>
		</section>
	);
}

export function SetStoryChartGroup(props: SetStoryChartGroupProps) {
	const {
		section,
		day,
		dayLabel,
		zone,
		open,
		filtered,
		layout,
		dir,
		compact,
		tone = 'detail',
		ownerHref,
		live,
		onOpenChange,
	} = props;
	const { entry, chartLabel } = section;
	const bodyId = `set-story-${entry.key.replace(/[^\w-]/g, '-')}-${day}`;
	// D50: an empty day that lies in a documented hole of this chart says why (display only).
	const emptyGap = entry.chart ? rangeGapOf(entry.chart.id, day, day, zone) : null;
	const cardRows = useMemo(
		() => (dir === 'asc' ? section.rows : [...section.rows].reverse()),
		[section.rows, dir],
	);

	// The card header carries the chart colour code (detail tone); the recap keeps its darker surface.
	const headClass = entry.chart
		? tone === 'recap'
			? 'bg-recap-head'
			: PAIR_HEAD_CLASS[entry.chart.id]
		: undefined;

	return (
		<section
			data-slot="set-story-chart"
			data-chart={chartLabel}
			aria-label={`${chartLabel} · ${dayLabel}`}
			data-tone={tone}
			className={cn(
				'flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 shadow-2xs',
				tone === 'recap' ? 'bg-recap' : 'bg-card',
			)}
		>
			<header
				className={cn(
					'flex flex-wrap items-center gap-3 px-4',
					compact ? 'min-h-11 py-2' : 'min-h-14 py-3',
					headClass,
				)}
			>
				<ChartBadge chart={entry.chart} pair={entry.pair} showVenue />
				<span className="font-mono text-xs text-muted-foreground tabular-nums">
					{countText(section.rows.length, section.total, filtered)}
				</span>
				{live ? (
					<LiveProvisionalBadge context={`${chartLabel} · ${dayLabel} (${day})`} />
				) : null}
				{live?.pill ? <LiveChartPillBadge pill={live.pill} /> : null}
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
			{section.pointers.length > 0 ? (
				<div className="border-t border-border/60 px-4 py-2">
					<OwnerPointerLines pointers={section.pointers} zone={zone} href={ownerHref} />
				</div>
			) : null}
			<div
				id={bodyId}
				hidden={!open || section.state === 'moved-away'}
				className="border-t border-border/60"
			>
				{/* A collapsed group mounts nothing: its rows cost no DOM until it opens (D20). */}
				{!open || section.state === 'moved-away' ? null : section.state === 'no-data' ? (
					<div className="hatch flex flex-col gap-1 px-4 py-5">
						<p className="text-sm font-semibold text-foreground">
							No data for {chartLabel} on {dayLabel}
							{emptyGap ? <DataGapPill note={emptyGap.note} /> : null}
						</p>
						<p className="font-mono text-xs text-muted-foreground">
							{chartLabel} · {entry.pair} · {day} · {zone}
						</p>
					</div>
				) : section.state === 'no-match' ? (
					<EmptyState
						kind="search"
						size="compact"
						title="No records match the filters"
						description={`${section.total} records of ${chartLabel} on ${dayLabel} are hidden by the search or filters.`}
					/>
				) : layout === 'cards' ? (
					<RecordCards
						rows={cardRows}
						showChart={false}
						tint={false}
						compact={compact}
						tone={tone}
					/>
				) : (
					<TableBody
						section={section}
						day={day}
						dayLabel={dayLabel}
						zone={zone}
						dir={dir}
						compact={compact}
						tone={tone}
					/>
				)}
			</div>
		</section>
	);
}
