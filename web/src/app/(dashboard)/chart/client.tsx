'use client';

import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { PipelineNotices } from '@/app/(dashboard)/single-story/_components/pipeline-notices';
import {
	ChartCanvas,
	type ChartIndicators,
	type ChartTool,
} from '@/components/chart-canvas/chart-canvas';
import type { Drawing } from '@/components/chart-canvas/draw';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { Skeleton } from '@/components/ui/skeleton';
import type { ChartId } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useActiveRange } from '@/hooks/use-active-range';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import type { Candle, Timeframe } from '@/lib/chart-view/candles';
import { clockMs } from '@/lib/chart-view/time-axis';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { addTradingDays } from '@/lib/trading-day';
import { calendarSpanOf, daysInRange, rangeLabel } from '@/lib/trading-range';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import { useSstRange } from '@/services/sst/get-sst-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf } from '@/services/sst/mappers';
import { useViewSettings } from '@/stores/view-settings';
import { buildTspData } from '../single-story/_lib/tsp-view';
import { ChartControls, DrawBar } from './_components/chart-controls';
import { ChartTabs } from './_components/chart-tabs';
import { MarkerTable } from './_components/marker-table';
import { PriceFeedNotice } from './_components/price-feed-notice';
import { markerCounts, pipeMarkersOf, sortMarkers, sstMarkersOf } from './_lib/chart-markers';
import { type ChartTimeframeParam, chartSearchParams, chartUrlOptions } from './search-params';

const ROW_HEIGHT = { comfortable: 36, compact: 28 } as const;
const TF_MINUTES: Readonly<Record<ChartTimeframeParam, Timeframe>> = { M15: 15, H1: 60, H4: 240 };
/** No price series exists in API v1 (contract: planned GET /api/v2/pairs/{chart}/candles). */
const NO_CANDLES: readonly Candle[] = [];
const DEFAULT_INDICATORS: ChartIndicators = {
	ma: false,
	ema: false,
	volume: false,
	sst: true,
	pipe: true,
};

/**
 * Chart page: a TradingView-style canvas over the selected trading-day range, one chart at a time
 * (tabs or the TelemetryDesk). There is no real price feed in API v1, so the canvas shows the
 * explicit empty price state and the SST / PIPE marker timeline; no synthetic price is ever drawn.
 */
export function ChartClient() {
	const [url, setUrl] = useQueryStates(chartSearchParams, chartUrlOptions);
	const chart: ChartId = url.chart ?? 'peth';
	const tfParam: ChartTimeframeParam = url.tf ?? 'M15';
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	const zones = useSstZones();
	// The lookup can sit in the client cache while the server HTML was built without it (see use-active-range).
	const hydrated = useIsHydrated();
	const zone = hydrated && zones.data ? defaultZoneOf(zones.data) : undefined;
	const density = useViewSettings((state) => state.density);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const sst = useSstRange(days, zone);
	const span = range ? calendarSpanOf(range) : { from: '', to: '' };
	const pipeline = useGetPipelineAll(
		{ from: span.from, to: span.to, limit: PIPELINE_MAX_LIMIT },
		range !== undefined,
	);
	const [indicators, setIndicators] = useState<ChartIndicators>(DEFAULT_INDICATORS);
	const [tool, setTool] = useState<ChartTool>('cursor');
	const [drawings, setDrawings] = useState<
		Readonly<Partial<Record<ChartId, readonly Drawing[]>>>
	>({});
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
		return sortMarkers([...sstMarkersOf(chart, records), ...pipeMarkersOf(chart, data.rows)]);
	}, [range, pipeline.data, sst.charts, sst.isPending, sst.isError, chart]);

	const greyTint = useViewSettings((state) => state.greyNotInPrezone);
	const canvasMarkers = useMemo(
		() => markers?.map((marker) => ({ ...marker, grey: marker.grey && greyTint })) ?? null,
		[markers, greyTint],
	);

	const outsideSix = useMemo(
		() =>
			sst.charts
				.filter((entry) => !entry.chart)
				.reduce((sum, entry) => sum + entry.records.length, 0),
		[sst.charts],
	);

	const window = useMemo(() => {
		if (!range) return null;
		const fromMs = clockMs(`${addTradingDays(range.start, -1)} 17:00:00`);
		const toMs = clockMs(`${range.end} 17:00:00`);
		return fromMs === null || toMs === null ? null : { fromMs, toMs };
	}, [range]);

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
	const hasPrice = NO_CANDLES.length > 0;
	const counts = markers ? markerCounts(markers) : null;
	const label =
		range && counts
			? `Chart ${chart}, ${rangeLabel(range)}, times in ET, ${NO_CANDLES.length} price bars, ${counts.sst} SST and ${counts.pipe} PIPE markers`
			: `Chart ${chart}`;

	function setChart(id: ChartId) {
		void setUrl({ chart: id === 'peth' ? null : id });
	}
	function addDrawing(drawing: Drawing) {
		setDrawings((current) => ({ ...current, [chart]: [...(current[chart] ?? []), drawing] }));
	}

	return (
		<>
			<PageHead
				title="Chart"
				info={
					range
						? `${rangeLabel(range)} · trading day starts 17:00 ET · times are ET`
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
			) : loading || !markers || !window || !range || !counts ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : (
				<div className="flex flex-col gap-3">
					{pipeline.data ? <PipelineNotices data={pipeline.data} /> : null}
					<ChartControls
						timeframe={tfParam}
						onTimeframe={(value) => void setUrl({ tf: value === 'M15' ? null : value })}
						indicators={indicators}
						onIndicator={(key) =>
							setIndicators((current) => ({ ...current, [key]: !current[key] }))
						}
						hasPrice={hasPrice}
						onFit={() => setFitToken((value) => value + 1)}
					/>
					{hasPrice ? null : <PriceFeedNotice />}
					<div className="relative">
						<DrawBar
							tool={tool}
							onTool={setTool}
							onClear={() => setDrawings((current) => ({ ...current, [chart]: [] }))}
							enabled={hasPrice}
							className="top-14 left-2.5"
						/>
						<ChartCanvas
							chart={chart}
							candles={NO_CANDLES}
							markers={canvasMarkers ?? markers}
							timeframe={TF_MINUTES[tfParam]}
							indicators={indicators}
							tool={tool}
							window={window}
							drawings={drawings[chart] ?? []}
							onAddDrawing={addDrawing}
							fitToken={fitToken}
							label={label}
						/>
					</div>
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
						<span>{NO_CANDLES.length} price bars</span>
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
							title={`No data for ${chart} · ${rangeLabel(range)}`}
							description="No sst record and no pipeline transaction in this range."
						/>
					) : null}
					<section aria-label={`Markers of ${chart}`} className="flex flex-col gap-2">
						<h2 className="text-sm font-semibold">Markers · every record as a row</h2>
						<MarkerTable
							markers={markers}
							rowHeight={ROW_HEIGHT[density]}
							label={`Markers of ${chart}, ${rangeLabel(range)}, times in ET`}
						/>
					</section>
				</div>
			)}
		</>
	);
}
