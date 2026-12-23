'use client';

import { DownloadIcon } from 'lucide-react';
import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { Button } from '@/components/ui/button';
import { CHARTS } from '@/config/charts';
import { liveChartPillsOf } from '@/lib/live-day-status';
import { labelOf, nonDefaultZone, type TradingDay } from '@/lib/trading-day';
import { useSstOwnerDays } from '@/services/sst/get-sst-owner-days';
import { usePairFilter } from '@/stores/pair-filter';
import type { SetStoryChart, SstLiveDay } from '@/types/sst';
import { buildSetStoryCsv, csvFileName } from '../_lib/csv';
import { hasActiveRecordFilter, type SetStoryFilters } from '../_lib/filters';
import { computeKpis } from '../_lib/stats';
import {
	buildDayView,
	type SortDir,
	storedVisibleCharts,
	type ViewLayout,
	type ViewMode,
} from '../_lib/view-model';
import { setStorySearchParams, setStoryUrlOptions } from '../search-params';
import { HiddenChartHeader, type LiveChartMark, SetStoryChartGroup } from './chart-group';
import { FilterStatus } from './filter-status';
import { KpiStrip } from './kpi-strip';
import { LiveDayStatus } from './live-day-status';
import { MergedTable } from './merged-table';
import { OwnerPointerLines } from './owner-pointers';
import { RecordCards } from './record-cards';
import { ChartCardsSkeleton } from './states';

const EMPTY_CHARTS: readonly SetStoryChart[] = [];
const NO_OPEN_LIVE: ReadonlySet<TradingDay> = new Set();

function downloadText(text: string, fileName: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = fileName;
	anchor.click();
	URL.revokeObjectURL(url);
}

/** Bulk expand / collapse command: a new `epoch` resets every per-group override to `open`. */
export interface BulkOpen {
	readonly open: boolean;
	readonly epoch: number;
}

interface SetStoryDayProps {
	day: TradingDay;
	zone: string;
	showHeading: boolean;
	mode: ViewMode;
	layout: ViewLayout;
	dir: SortDir;
	compact: boolean;
	bulk: BulkOpen;
	/** D54: the live status of this trading day (serving on only); undefined for a batch-history day. */
	live?: SstLiveDay;
	/** D54: every open live day (serving on only); a window of this day that is an open live day polls too. */
	openLiveDays?: ReadonlySet<TradingDay>;
	onClearFilters: () => void;
}

function filterParts(filters: SetStoryFilters, hiddenCount: number): string[] {
	const parts: string[] = [];
	if (filters.zone)
		parts.push(`detection zone ${filters.zone === 'pre' ? 'Prezone' : 'Postzone'}`);
	if (filters.withStatus) parts.push('with status');
	if (filters.chart !== 'all') parts.push(`chart ${filters.chart}`);
	if (filters.statuses.length > 0) parts.push(`status ${filters.statuses.join(', ')}`);
	if (filters.q.trim() !== '') parts.push(`search "${filters.q.trim()}"`);
	if (hiddenCount > 0) parts.push(`charts ${CHARTS.length - hiddenCount}/${CHARTS.length}`);
	return parts;
}

/**
 * One trading day of one zone: KPI strip, filter status and the records (by chart or merged,
 * table or cards). The page renders one block per day of the range, so every day stays reachable
 * and the PAGE scrolls (no row cap, D20).
 */
export function SetStoryDay({
	day,
	zone,
	showHeading,
	mode,
	layout,
	dir,
	compact,
	bulk,
	live,
	openLiveDays = NO_OPEN_LIVE,
	onClearFilters,
}: SetStoryDayProps) {
	const [url] = useQueryStates(setStorySearchParams, setStoryUrlOptions);
	const hiddenCharts = usePairFilter((state) => state.hidden);
	// D44: the records of the day by OWNER day (the trading day their MC started), one read path for every page.
	const days = useMemo(() => [day], [day]);
	// D54: an open live day polls its clock windows; a final live day and a history day do not.
	const openLive = useMemo(() => {
		if (!live || live.isFinal || openLiveDays.has(live.tradingDay)) return openLiveDays;
		return new Set([...openLiveDays, live.tradingDay]);
	}, [live, openLiveDays]);
	const owner = useSstOwnerDays(days, zone, openLive);
	const livePills = useMemo(() => (live && !live.isFinal ? liveChartPillsOf(live) : []), [live]);
	const liveMarkOf = (chartId: string | undefined): LiveChartMark | undefined =>
		live && !live.isFinal
			? { pill: livePills.find((pill) => pill.chart === chartId) }
			: undefined;
	const [overrides, setOverrides] = useState<Readonly<Record<string, boolean>>>({});
	const dayData = owner.byDay.get(day);
	const ready = owner.status === 'ready' && dayData !== undefined;
	const charts = dayData?.charts ?? EMPTY_CHARTS;
	const filters = useMemo<SetStoryFilters>(
		() => ({
			q: url.q,
			statuses: url.status,
			chart: url.chart,
			zone: url.dz,
			withStatus: url.ws,
			datasetZone: zone,
		}),
		[url.q, url.status, url.chart, url.dz, url.ws, zone],
	);
	const view = useMemo(
		() => buildDayView({ charts, day, filters, hiddenCharts, dir }),
		[charts, day, filters, hiddenCharts, dir],
	);
	const kpis = useMemo(
		() => computeKpis(charts, view.shown, day, zone),
		[charts, view.shown, day, zone],
	);
	const dayLabel = labelOf(day, zone);
	// An empty day names its zone in the title when the zone is not the default Zone 1.
	const zoneTitleSuffix = nonDefaultZone(zone) === undefined ? '' : ` in ${zone}`;
	// D44: a day with no record but with pointers says it once, in the pointer block (no second empty state).
	const movedAwayOnly = view.empty === 'no-records' && view.pointers.length > 0;
	const filtered =
		hasActiveRecordFilter(filters) || url.chart !== 'all' || hiddenCharts.length > 0;
	// CSV == stored sst values: the display rewrites of D34 / D37 never reach the export.
	const visible = useMemo(() => storedVisibleCharts(view), [view]);

	// A new bulk command (Expand all / Collapse all / auto-expand) clears the per-group overrides.
	// biome-ignore lint/correctness/useExhaustiveDependencies: epoch is the trigger
	useEffect(() => setOverrides({}), [bulk.epoch]);

	return (
		<section
			aria-label={`Trading day ${dayLabel}`}
			data-slot="set-story-day"
			data-day={day}
			className="flex flex-col gap-3"
		>
			{showHeading ? (
				<h2 className="font-mono text-sm font-semibold">
					{dayLabel} · {day}
				</h2>
			) : null}
			{live ? <LiveDayStatus live={live} /> : null}
			{ready ? <KpiStrip kpis={kpis} filtered={filtered} /> : null}
			{ready ? (
				<div className="flex flex-wrap items-center gap-2">
					{filtered ? (
						<FilterStatus
							shown={view.shown}
							total={view.total}
							parts={filterParts(filters, hiddenCharts.length)}
							onClear={onClearFilters}
						/>
					) : null}
					<Button
						variant="outline"
						size="sm"
						className="ml-auto"
						disabled={view.shown === 0}
						onClick={() =>
							downloadText(
								buildSetStoryCsv(visible, day, zone),
								csvFileName(day, zone),
							)
						}
					>
						<DownloadIcon data-icon="inline-start" />
						Export CSV
					</Button>
				</div>
			) : null}
			{ready && owner.notice ? (
				<p role="status" className="m-0 font-mono text-xs text-muted-foreground">
					{owner.notice}
				</p>
			) : null}
			{ready && mode === 'merge' && view.pointers.length > 0 ? (
				<div className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-card px-4 py-2">
					{movedAwayOnly ? (
						<p
							data-slot="owner-empty"
							className="m-0 text-sm font-semibold text-foreground"
						>
							No records are listed on this trading day ({dayLabel}): its clock window
							holds only records of an earlier trading day.
						</p>
					) : null}
					<OwnerPointerLines pointers={view.pointers} zone={zone} />
				</div>
			) : null}
			{owner.status === 'error' ? (
				<ProblemErrorState error={owner.error} onRetry={() => owner.refetch()} />
			) : !ready ? (
				<ChartCardsSkeleton />
			) : mode === 'merge' ? (
				movedAwayOnly ? null : view.empty !== 'none' ? (
					<EmptyState
						kind="search"
						framed
						size="compact"
						title={
							view.empty === 'no-match'
								? `${view.total} records on this day, 0 match the current filter`
								: `No records on this trading day (${dayLabel})${zoneTitleSuffix}`
						}
						description={
							view.empty === 'no-match'
								? 'Use Clear filters to see them.'
								: `${zone} · all charts · ${day}`
						}
					/>
				) : layout === 'cards' ? (
					<div className="rounded-2xl border border-border/80 bg-card">
						<RecordCards rows={view.merged} showChart tint compact={compact} />
					</div>
				) : (
					<MergedTable rows={view.merged} dayLabel={dayLabel} compact={compact} />
				)
			) : (
				<div className="flex flex-col gap-4">
					{view.empty === 'no-match' ? (
						<p role="status" className="m-0 text-sm font-semibold text-foreground">
							{view.total} records on this day, 0 match the current filter
						</p>
					) : null}
					{view.sections.map((section) =>
						section.state === 'hidden' ? (
							<HiddenChartHeader key={section.key} section={section} zone={zone} />
						) : (
							<SetStoryChartGroup
								key={section.key}
								section={section}
								day={day}
								dayLabel={dayLabel}
								zone={zone}
								filtered={filtered}
								layout={layout}
								dir={dir}
								compact={compact}
								live={liveMarkOf(section.entry.chart?.id)}
								open={overrides[section.key] ?? bulk.open}
								onOpenChange={(open) =>
									setOverrides((current) => ({ ...current, [section.key]: open }))
								}
							/>
						),
					)}
				</div>
			)}
		</section>
	);
}
