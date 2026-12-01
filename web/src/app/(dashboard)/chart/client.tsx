'use client';

import dynamic from 'next/dynamic';
import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { PipelineNotices } from '@/app/(dashboard)/tsp-log/_components/pipeline-notices';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { Skeleton } from '@/components/ui/skeleton';
import type { ChartId } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useActiveRange } from '@/hooks/use-active-range';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { calendarSpanOf, daysInRange, rangeLabel } from '@/lib/trading-range';
import type { CandleTimeframe } from '@/schemas/pairs';
import { useGetPairCandles } from '@/services/pairs/get-pair-candles';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import { useSstRange } from '@/services/sst/get-sst-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf } from '@/services/sst/mappers';
import { useViewSettings } from '@/stores/view-settings';
import { buildTspData } from '../tsp-log/_lib/tsp-view';
import { ChartControls, type ChartLayers } from './_components/chart-controls';
import { ChartLegend } from './_components/chart-legend';
import { ChartTabs } from './_components/chart-tabs';
import { MarkerTable } from './_components/marker-table';
import { PriceState } from './_components/price-state';
import { markerCounts, pipeMarkersOf, sortMarkers, sstMarkersOf } from './_lib/chart-markers';
import { cycleMarkersOf } from './_lib/cycle-events';
import { chartSearchParams, chartUrlOptions, DEFAULT_TIMEFRAME } from './search-params';

const ROW_HEIGHT = { comfortable: 36, compact: 28 } as const;
const DEFAULT_LAYERS: ChartLayers = { volume: true, sst: true, pipe: true, cycle: true };
const CHART_SKELETON = 'h-[420px] w-full rounded-2xl';

/** lightweight-charts touches `window` and canvas: client only (ADR 0008). */
const PriceChart = dynamic(
	() => import('./_components/price-chart').then((module) => module.PriceChart),
	{ ssr: false, loading: () => <Skeleton className={CHART_SKELETON} /> },
);

/**
 * Chart page: real candles of one chart over the selected trading-day range (`/v2/pairs/{chart}/candles`,
 * D23) drawn with lightweight-charts (D24), with the SST and PIPE records as series markers. The
 * candle area has its own empty / 503 / error states; the marker table below is the accessible
 * fallback and lists every record whatever the price feed does.
 */
export function ChartClient() {
	const [url, setUrl] = useQueryStates(chartSearchParams, chartUrlOptions);
	const chart: ChartId = url.chart ?? 'peth';
	const tf: CandleTimeframe = url.tf ?? DEFAULT_TIMEFRAME;
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	const zones = useSstZones();
	// The lookup can sit in the client cache while the server HTML was built without it (see use-active-range).
	const hydrated = useIsHydrated();
	const zone = hydrated && zones.data ? defaultZoneOf(zones.data) : undefined;
	const density = useViewSettings((state) => state.density);
	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const sst = useSstRange(days, zone);
	const span = range ? calendarSpanOf(range) : { from: '', to: '' };
	const pipeline = useGetPipelineAll(
		{ from: span.from, to: span.to, limit: PIPELINE_MAX_LIMIT },
		range !== undefined,
	);
	const candles = useGetPairCandles(
		{ chart, from: range?.start ?? '', to: range?.end ?? '', tf },
		range !== undefined,
	);
	const [layers, setLayers] = useState<ChartLayers>(DEFAULT_LAYERS);
	const [fitToken, setFitToken] = useState(0);

	useEffect(() => {
		void useViewSettings.persist.rehydrate();
	}, []);

	const markers = useMemo(() => {
		if (!range || !pipeline.data || sst.isPending || sst.isError) return null;
		const index = createPrezoneIndex(
			sst.charts.flatMap((entry) => {
				const id = entry.chart?.id;
				if (id === undefined) return [];
				return entry.records.map((record) => ({
					chart: id,
					timestamp: record.timestamp,
					detectionZone: record.detection_zone,
				}));
			}),
		);
		const data = buildTspData(pipeline.data.byChart, index, {
			from: range.start,
			to: range.end,
		});
		const records = sst.charts
			.filter((entry) => entry.chart?.id === chart)
			.flatMap((entry) => entry.records);
		const cycle = cycleMarkersOf(chart, pipeline.data.byChart[chart] ?? [], {
			from: range.start,
			to: range.end,
		});
		return sortMarkers([
			...sstMarkersOf(chart, records),
			...cycle,
			...pipeMarkersOf(chart, data.rows),
		]);
	}, [range, pipeline.data, sst.charts, sst.isPending, sst.isError, chart]);

	const outsideSix = useMemo(
		() =>
			sst.charts
				.filter((entry) => !entry.chart)
				.reduce((sum, entry) => sum + entry.records.length, 0),
		[sst.charts],
	);

	const loading = !zone || sst.isPending || pipeline.isPending;
	const error = pipeline.isError
		? pipeline.error
		: sst.isError
			? sst.error
			: zones.isError
				? zones.error
				: null;
	function retry() {
		if (pipeline.isError) void pipeline.refetch();
		if (sst.isError) sst.refetch();
		if (zones.isError) void zones.refetch();
	}
	const bars = candles.data?.candles ?? [];
	const hasPrice = bars.length > 0;
	const counts = markers ? markerCounts(markers) : null;
	const rangeText = range ? rangeLabel(range) : '';
	const label =
		range && counts
			? `Chart ${chart}, ${rangeText}, times in ET, ${bars.length} candles of ${tf} min, ${counts.sst} SST, ${counts.pipe} PIPE and ${counts.cycle} Cycle markers`
			: `Chart ${chart}`;

	function setChart(id: ChartId) {
		void setUrl({ chart: id === 'peth' ? null : id });
	}

	return (
		<>
			<PageHead
				title="Chart"
				info={
					range
						? `${rangeText} · trading day starts 17:00 ET · times are ET`
						: 'Trading day starts 17:00 ET'
				}
			/>
			<ChartTabs value={chart} onChange={setChart} />
			{error ? (
				<ProblemErrorState error={error} onRetry={retry} />
			) : !range && !datesPending && !datesError ? (
				<EmptyState
					kind="no-data"
					framed
					title="No trading days"
					description="The sst table holds no rows yet."
				/>
			) : loading || !markers || !range || !counts ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : (
				<div className="flex flex-col gap-3">
					{pipeline.data ? <PipelineNotices data={pipeline.data} /> : null}
					<ChartControls
						timeframe={tf}
						onTimeframe={(value) =>
							void setUrl({ tf: value === DEFAULT_TIMEFRAME ? null : value })
						}
						show={layers}
						onToggle={(key) =>
							setLayers((current) => ({ ...current, [key]: !current[key] }))
						}
						hasPrice={hasPrice}
						onFit={() => setFitToken((value) => value + 1)}
					/>
					<ChartLegend chart={chart} />
					{candles.isPending ? (
						<Skeleton className={CHART_SKELETON} />
					) : hasPrice ? (
						<PriceChart
							chart={chart}
							candles={bars}
							markers={markers}
							tf={tf}
							show={layers}
							greyTint={greyTint}
							fitToken={fitToken}
							label={label}
						/>
					) : (
						<PriceState
							chart={chart}
							rangeText={rangeText}
							series={candles.data}
							error={candles.isError ? candles.error : null}
							onRetry={() => void candles.refetch()}
						/>
					)}
					<p
						role="status"
						data-slot="chart-count"
						className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums"
					>
						<span className="text-foreground">
							{chart} · {markers.length} markers
						</span>
						<span>{counts.sst} SST</span>
						<span>{counts.pipe} PIPE</span>
						<span>{counts.cycle} Cycle</span>
						<span data-slot="candle-count">{bars.length} candles</span>
						{counts.unplaced > 0 ? (
							<span>{counts.unplaced} without a parseable time (table only)</span>
						) : null}
						{outsideSix > 0 ? (
							<span>
								{outsideSix} sst records of a pair outside the six charts (see Set
								Story)
							</span>
						) : null}
					</p>
					{markers.length === 0 ? (
						<EmptyState
							kind="no-data"
							size="compact"
							framed
							title={`No data for ${chart} · ${rangeText}`}
							description="No sst record, no cycle event and no pipeline transaction in this range."
						/>
					) : null}
					<section aria-label={`Markers of ${chart}`} className="flex flex-col gap-2">
						<h2 className="text-sm font-semibold">Markers · every record as a row</h2>
						<MarkerTable
							markers={markers}
							rowHeight={ROW_HEIGHT[density]}
							label={`Markers of ${chart}, ${rangeText}, times in ET`}
						/>
					</section>
				</div>
			)}
		</>
	);
}
