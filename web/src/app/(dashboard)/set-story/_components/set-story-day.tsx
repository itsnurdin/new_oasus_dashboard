'use client';

import { useQueryStates } from 'nuqs';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import { useSstGrouped } from '@/services/sst/get-sst-grouped';
import { usePairFilter } from '@/stores/pair-filter';
import type { SetStoryChart } from '@/types/sst';
import { buildSetStoryCsv, csvFileName } from '../_lib/csv';
import { applyFilters, hasActiveRecordFilter, type SetStoryFilters } from '../_lib/filters';
import { computeStats } from '../_lib/stats';
import { setStorySearchParams, setStoryUrlOptions } from '../search-params';
import { SetStoryChartGroup } from './chart-group';
import { SetStoryStats } from './set-story-stats';
import { ChartCardsSkeleton } from './states';
import { SstToolbar } from './toolbar';

const EMPTY_CHARTS: readonly SetStoryChart[] = [];

function downloadText(text: string, fileName: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = fileName;
	anchor.click();
	URL.revokeObjectURL(url);
}

/**
 * One trading day of one zone: stats, toolbar and the six chart cards. The page renders one of
 * these per day of the range, so every day of a multi-day range stays reachable. Charts hidden in
 * the shared pair filter are left out of the list (their records stay in the total).
 */
export function SetStoryDay({
	day,
	zone,
	showHeading,
}: {
	day: TradingDay;
	zone: string;
	showHeading: boolean;
}) {
	const [url, setUrl] = useQueryStates(setStorySearchParams, setStoryUrlOptions);
	const hiddenCharts = usePairFilter((state) => state.hidden);
	const grouped = useSstGrouped({ day, zone });
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
	const charts = grouped.data ?? EMPTY_CHARTS;
	const filters: SetStoryFilters = { q: url.q, statuses: url.status, chart: url.chart };
	const visible = useMemo(
		() =>
			applyFilters(charts, { q: url.q, statuses: url.status, chart: url.chart }).filter(
				({ entry }) => !entry.chart || !hiddenCharts.includes(entry.chart.id),
			),
		[charts, url.q, url.status, url.chart, hiddenCharts],
	);
	const stats = useMemo(() => computeStats(charts), [charts]);
	const shown = visible.reduce((total, entry) => total + entry.records.length, 0);
	const dayLabel = labelOf(day);
	const allOpen = visible.every(({ entry }) => !collapsed.has(entry.key));

	function setOpen(key: string, open: boolean) {
		setCollapsed((current) => {
			const next = new Set(current);
			if (open) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	return (
		<section
			aria-label={`Trading day ${dayLabel}`}
			data-slot="set-story-day"
			data-day={day}
			className="flex flex-col gap-4"
		>
			{showHeading ? (
				<h2 className="font-mono text-sm font-semibold">
					{dayLabel} · {day}
				</h2>
			) : null}
			{grouped.isSuccess ? <SetStoryStats stats={stats} /> : null}
			<SstToolbar
				q={url.q}
				statuses={url.status}
				chart={url.chart}
				shown={shown}
				total={stats.rows}
				allOpen={allOpen}
				onSearch={(q) => setUrl({ q: q || null })}
				onStatuses={(status) => setUrl({ status: status.length > 0 ? status : null })}
				onChart={(chart) => setUrl({ chart: chart === 'all' ? null : chart })}
				onToggleAll={() =>
					setCollapsed(
						allOpen ? new Set(visible.map(({ entry }) => entry.key)) : new Set(),
					)
				}
				onReset={() => setUrl({ q: null, status: null, chart: null })}
				onExport={() =>
					downloadText(buildSetStoryCsv(visible, day), csvFileName(day, zone))
				}
			/>
			{grouped.isError ? (
				<ProblemErrorState error={grouped.error} onRetry={() => void grouped.refetch()} />
			) : !grouped.isSuccess ? (
				<ChartCardsSkeleton />
			) : visible.length === 0 ? (
				<EmptyState
					kind="search"
					framed
					size="compact"
					title={`No charts shown for ${dayLabel}`}
					description="Every chart is hidden by the legend or the filters. Use Show all."
				/>
			) : (
				<div className="flex flex-col gap-4">
					{visible.map(({ entry, records }) => (
						<SetStoryChartGroup
							key={entry.key}
							entry={entry}
							records={records}
							day={day}
							dayLabel={dayLabel}
							zone={zone}
							filtered={hasActiveRecordFilter(filters)}
							open={!collapsed.has(entry.key)}
							onOpenChange={(open) => setOpen(entry.key, open)}
						/>
					))}
				</div>
			)}
		</section>
	);
}
