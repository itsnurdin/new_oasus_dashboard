'use client';

import { useQueryStates } from 'nuqs';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHeader, PageShell } from '@/components/page-header';
import { TradingDayPicker } from '@/components/trading-day-picker';
import { labelOf } from '@/lib/trading-day';
import { useSstDates } from '@/services/sst/get-sst-dates';
import { useSstGrouped } from '@/services/sst/get-sst-grouped';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf, latestDayOf } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/services/sst/types';
import { SetStoryChartGroup } from './_components/chart-group';
import { SetStoryStats } from './_components/set-story-stats';
import { ChartCardsSkeleton } from './_components/states';
import { SstToolbar } from './_components/toolbar';
import { ZoneTabs } from './_components/zone-tabs';
import { buildSetStoryCsv, csvFileName } from './_lib/csv';
import { applyFilters, hasActiveRecordFilter, type SetStoryFilters } from './_lib/filters';
import { computeStats } from './_lib/stats';
import { setStorySearchParams, setStoryUrlOptions } from './search-params';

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
 * Crypto Set Story: one trading day (UTC 17:00 to 17:00) of one zone, six chart cards in the
 * fixed order, one row per minute and one sub-row per sst record. State lives in the URL.
 */
export function SetStoryClient() {
	const [url, setUrl] = useQueryStates(setStorySearchParams, setStoryUrlOptions);
	const dates = useSstDates();
	const zones = useSstZones();
	const day = url.day ?? (dates.data ? latestDayOf(dates.data) : undefined);
	const zone = url.zone || (zones.data ? defaultZoneOf(zones.data) : undefined);
	const params = day && zone ? { day, zone } : undefined;
	const grouped = useSstGrouped(params);
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

	const charts = grouped.data ?? EMPTY_CHARTS;
	const filters: SetStoryFilters = { q: url.q, statuses: url.status, chart: url.chart };
	const visible = useMemo(
		() => applyFilters(charts, { q: url.q, statuses: url.status, chart: url.chart }),
		[charts, url.q, url.status, url.chart],
	);
	const stats = useMemo(() => computeStats(charts), [charts]);
	const shown = visible.reduce((total, entry) => total + entry.records.length, 0);
	const dayLabel = day ? labelOf(day) : '';
	const allOpen = visible.every(({ entry }) => !collapsed.has(entry.key));
	const lookupError = !params && (dates.isError || zones.isError);

	function setOpen(key: string, open: boolean) {
		setCollapsed((current) => {
			const next = new Set(current);
			if (open) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	return (
		<PageShell>
			<PageHeader
				title="Crypto Set Story"
				description={
					day
						? `${dayLabel} · trading day ${day} · UTC 17:00 to 17:00 · ${zone ?? ''}`
						: 'Trading day UTC 17:00 to 17:00'
				}
				actions={
					<TradingDayPicker
						options={dates.data ?? []}
						value={day}
						onChange={(next) => setUrl({ day: next })}
						disabled={!dates.data}
					/>
				}
			/>
			<ZoneTabs
				zones={zones.data ?? []}
				value={zone}
				onChange={(next) => setUrl({ zone: next })}
			/>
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
					day &&
					zone &&
					downloadText(buildSetStoryCsv(visible, day), csvFileName(day, zone))
				}
			/>
			{lookupError ? (
				<ProblemErrorState
					error={dates.error ?? zones.error}
					onRetry={() => {
						void dates.refetch();
						void zones.refetch();
					}}
				/>
			) : !day && dates.isSuccess && dates.data.length === 0 ? (
				<EmptyState
					kind="no-data"
					framed
					title="No trading days"
					description="The sst table holds no rows yet."
				/>
			) : grouped.isError ? (
				<ProblemErrorState error={grouped.error} onRetry={() => void grouped.refetch()} />
			) : !grouped.isSuccess || !day || !zone ? (
				<ChartCardsSkeleton />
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
		</PageShell>
	);
}
