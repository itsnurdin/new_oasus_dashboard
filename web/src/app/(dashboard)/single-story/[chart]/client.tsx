'use client';

import { useSearchParams } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { useEffect, useMemo } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { Segmented } from '@/components/segmented/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { WindowedList } from '@/components/windowed-list';
import { ZoneContextNote } from '@/components/zone-note';
import { type ChartId, chartById } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useActiveRange } from '@/hooks/use-active-range';
import { useActiveZone } from '@/hooks/use-active-zone';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { rangeGapOf } from '@/lib/data-gaps';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { zoneSpecOf, zoneWindowText } from '@/lib/trading-day';
import { calendarSpanOf, daysInRange, rangeLabel } from '@/lib/trading-range';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import { usePipelineLiveStatus } from '@/services/pipeline/get-pipeline-live-status';
import { useSstOwnerDays } from '@/services/sst/get-sst-owner-days';
import { useSstRange } from '@/services/sst/get-sst-range';
import { withActiveZone } from '@/services/sst/mappers';
import { useViewSettings } from '@/stores/view-settings';
import type { PipelineRow } from '@/types/pipeline';
import { computeKpis } from '../../set-story/_lib/stats';
import type { ViewLayout } from '../../set-story/_lib/view-model';
import { PipelineNotices } from '../../tsp-log/_components/pipeline-notices';
import { ChartSwitcher } from '../_components/chart-switcher';
import { SingleStoryLiveStrip } from '../_components/live-strip';
import { LogicCard } from '../_components/logic-card';
import { McSection } from '../_components/mc-section';
import { SingleKpis } from '../_components/single-kpis';
import { StatusHeader } from '../_components/status-header';
import { StoryDay } from '../_components/story-day';
import { openLiveDaysInRange } from '../_lib/live-days';
import {
	buildPipelineView,
	carryPointersOf,
	groupByMc,
	type PipelineInput,
	pointerContextOf,
	splitCarry,
	verdictOf,
} from '../_lib/pipeline-view';
import { dayStatusesOf } from '../_lib/status-header';
import { singleStorySearchParams, singleStoryUrlOptions } from '../search-params';

/** First guess of one day block in px; the real height is measured when the block mounts. */
const STORY_DAY_ESTIMATE = 700;

const LAYOUTS = [
	{ value: 'table', label: 'Table' },
	{ value: 'cards', label: 'Cards' },
] as const;

function inputOf(row: PipelineRow): PipelineInput {
	return {
		time: row.cells.time ?? '',
		mcId: row.cells.MC_id ?? '',
		mr: row.cells.MR ?? '',
		action: row.cells.action ?? '',
		entryType: row.cells.EntryType ?? '',
		exitType: row.cells.ExitType ?? '',
		tpPdLtime: row.cells.TpPdLtime ?? '',
	};
}

/**
 * Single Story of one chart over the shared trading-day range: KPI strip, the status header (D57) with the day-cut rule (17:00 ET in Zone 1),
 * the Single Story recap (same chart group component as /set-story) and the Single Story encounter list (one card per MC).
 * Clock values are ET as stored (D19). Nothing is capped: the page scrolls.
 */
export function SingleStoryClient({ chartId }: { chartId: ChartId }) {
	const chart = chartById(chartId);
	const [url, setUrl] = useQueryStates(singleStorySearchParams, singleStoryUrlOptions);
	const search = useSearchParams().toString();
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	// The ONE global zone (`?zone=`, absent = Zone 1). `value` is known on the first render (URL only); `zone` waits for
	// hydration and the zone list, so no request starts for a zone that has not settled.
	const active = useActiveZone();
	const { zone, value: zoneValue } = active;
	const zoneSpec = zoneSpecOf(zoneValue);
	const windowText = zoneWindowText(zoneValue);
	// Head line without a range: the window text as a sentence ("Trading day starts 17:00 ET").
	const windowSentence = windowText.startsWith('trading')
		? `T${windowText.slice(1)}`
		: windowText;
	// Cache-dependent branches wait for hydration: the cache can hold data the server HTML lacks.
	const hydrated = useIsHydrated();
	const settings = useViewSettings();
	const layout: ViewLayout = url.layout ?? settings.defaultLayout;
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	// D-48: live Single Story status, 30 s poll; days only while its serving switch is on. Only the queries of an
	// open live day of the range poll; with serving off the page sends the queries of today.
	// A zone the live engine does not serve neither polls nor shows the live status.
	const liveStatus = usePipelineLiveStatus(zoneSpec.liveServed, zoneValue);
	const live = hydrated && zoneSpec.liveServed ? liveStatus.data : undefined;
	const openLive = useMemo(() => openLiveDaysInRange(live, days), [live, days]);
	const sst = useSstRange(days, zone, openLive);
	// D44: the recap and the KPIs read the records by OWNER day (the day their MC started); `sst` (clock) feeds the grey index.
	const owner = useSstOwnerDays(days, zone, openLive);
	const span = range ? calendarSpanOf(range, zoneValue) : { from: '', to: '' };
	const pipeline = useGetPipelineAll(
		withActiveZone({ from: span.from, to: span.to, limit: PIPELINE_MAX_LIMIT }, zoneValue),
		range !== undefined,
		openLive.size > 0,
	);

	useEffect(() => {
		void useViewSettings.persist.rehydrate();
	}, []);

	const mine = useMemo(
		() => sst.charts.filter((entry) => entry.chart?.id === chartId),
		[sst.charts, chartId],
	);
	const groups = useMemo(() => {
		if (!range || !pipeline.data || sst.isPending || sst.isError) return null;
		const index = createPrezoneIndex(
			mine.flatMap((entry) =>
				entry.records.map((record) => ({
					chart: chartId,
					timestamp: record.timestamp,
					detectionZone: record.detection_zone,
				})),
			),
			zoneValue,
		);
		// The page lists the rows it owns (D41); the carry rows of the previous day MC are only counted, for the pointer line.
		const { shown: view, hidden } = splitCarry(
			buildPipelineView(
				chartId,
				pipeline.data.byChart[chartId],
				inputOf,
				index,
				{ from: range.start, to: range.end },
				{ carry: 'list', zone: zoneValue },
			),
		);
		return { view, groups: groupByMc(view), pointers: carryPointersOf(hidden, zoneValue) };
	}, [range, pipeline.data, mine, chartId, sst.isPending, sst.isError, zoneValue]);

	const ownedMine = useMemo(
		() =>
			days.flatMap((day) =>
				(owner.byDay.get(day)?.charts ?? []).filter((entry) => entry.chart?.id === chartId),
			),
		[days, owner.byDay, chartId],
	);
	const kpis = useMemo(
		() =>
			computeKpis(
				ownedMine,
				ownedMine.reduce((sum, entry) => sum + entry.records.length, 0),
				range?.start ?? '',
				zoneValue,
			),
		[ownedMine, range, zoneValue],
	);
	const mcGroups = groups?.groups.filter((group) => group.mcId !== '') ?? [];
	const crossing = mcGroups.filter((group) => group.carry > 0 || group.tail > 0);
	const verdict = groups
		? verdictOf(chartId, groups.groups, groups.pointers.length, zoneValue)
		: null;
	const compact = settings.density === 'compact';
	// D57: the status header (latest detection, latest HLOC, state pill) per shown trading day, newest first.
	const pipelineRows = pipeline.data?.byChart[chartId];
	const statuses = useMemo(
		() =>
			pipelineRows
				? dayStatusesOf({ chart: chartId, days, rows: pipelineRows, live, zone: zoneValue })
				: null,
		[chartId, days, pipelineRows, live, zoneValue],
	);

	return (
		<PageShell>
			<PageHead
				title={`Single Story · ${chart.label}`}
				info={
					range
						? `${chart.venue} ${chart.asset} · ${rangeLabel(range, zoneValue)} · ${windowText} · times are ET`
						: windowSentence
				}
			/>
			<ZoneContextNote zone={zoneValue} />
			{active.isUnknown ? (
				<p
					role="status"
					data-slot="zone-unknown-note"
					className="m-0 font-mono text-xs text-muted-foreground"
				>
					{zoneValue} is not in the zone list: no records are served for it.
				</p>
			) : null}
			<ChartSwitcher active={chartId} search={search === '' ? '' : `?${search}`} />
			<SingleStoryLiveStrip chart={chartId} live={live} shown={days} />
			{!range && !datesPending && !datesError ? (
				<EmptyState
					kind="no-data"
					framed
					title="No trading days"
					description={
						active.isDefault
							? 'The sst table holds no rows yet.'
							: `The sst table holds no rows of ${zoneValue}.`
					}
				/>
			) : !range || !zone ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : (
				<div className="flex flex-col gap-6">
					<SingleKpis
						kpis={kpis}
						mcCount={mcGroups.length}
						crossing={crossing.length}
						zone={zoneValue}
					/>
					{statuses ? (
						<StatusHeader chart={chart.label} statuses={statuses}>
							{verdict ? (
								<LogicCard
									zone={zoneValue}
									chart={chart.label}
									verdict={verdict}
									crossing={crossing}
								/>
							) : null}
						</StatusHeader>
					) : null}
					<section
						aria-label={`Single Story recap of ${chart.label}`}
						className="flex flex-col gap-3"
					>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h2 className="text-sm font-semibold">Single Story recap</h2>
							<Segmented
								label="Layout"
								value={layout}
								options={LAYOUTS}
								onChange={(next) => void setUrl({ layout: next })}
							/>
						</div>
						{owner.status === 'ready' && owner.notice ? (
							<p
								role="status"
								className="m-0 font-mono text-xs text-muted-foreground"
							>
								{owner.notice}
							</p>
						) : null}
						{owner.status === 'error' ? (
							<ProblemErrorState
								error={owner.error}
								onRetry={() => owner.refetch()}
							/>
						) : owner.status !== 'ready' ? (
							<Skeleton className="h-96 w-full rounded-2xl" />
						) : (
							<WindowedList
								items={days}
								getKey={(day) => day}
								estimateSize={STORY_DAY_ESTIMATE}
								noun={days.length === 1 ? 'trading day' : 'trading days'}
								itemClassName="pb-3"
								renderItem={(day) => (
									<StoryDay
										chart={chartId}
										day={day}
										charts={owner.byDay.get(day)?.charts ?? []}
										zone={zone}
										layout={layout}
										compact={compact}
										showHeading={days.length > 1}
									/>
								)}
							/>
						)}
					</section>
					{pipeline.isError || sst.isError ? (
						<ProblemErrorState
							error={pipeline.isError ? pipeline.error : sst.error}
							onRetry={() => {
								if (pipeline.isError) void pipeline.refetch();
								if (sst.isError) sst.refetch();
							}}
						/>
					) : pipeline.isPending || !groups ? (
						<Skeleton className="h-64 w-full rounded-2xl" />
					) : (
						<>
							{pipeline.data ? <PipelineNotices data={pipeline.data} /> : null}
							<McSection
								chart={chart.label}
								groups={groups.groups}
								columns={pipeline.data?.columns ?? []}
								rowCount={groups.view.length}
								pointers={groups.pointers}
								pointerContext={pointerContextOf(range, zoneValue)}
								emptyGapNote={
									rangeGapOf(chartId, range.start, range.end, zoneValue)?.note ??
									null
								}
								zone={zoneValue}
							/>
						</>
					)}
				</div>
			)}
		</PageShell>
	);
}
