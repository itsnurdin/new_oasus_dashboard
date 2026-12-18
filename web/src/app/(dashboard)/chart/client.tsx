'use client';

import dynamic from 'next/dynamic';
import { useQueryStates } from 'nuqs';
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { PipelineNotices } from '@/app/(dashboard)/tsp-log/_components/pipeline-notices';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { Skeleton } from '@/components/ui/skeleton';
import { ZoneOneNote } from '@/components/zone-note';
import type { ChartId } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useActiveRange } from '@/hooks/use-active-range';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { rangeGapOf } from '@/lib/data-gaps';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { calendarSpanOf, daysInRange, rangeLabel } from '@/lib/trading-range';
import type { CandleTimeframe } from '@/schemas/pairs';
import { useGetPairCandles } from '@/services/pairs/get-pair-candles';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import { useSstRange } from '@/services/sst/get-sst-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { DEFAULT_ZONE } from '@/services/sst/mappers';
import { useViewSettings } from '@/stores/view-settings';
import type { PairCandle } from '@/types/pairs';
import { buildTspData } from '../tsp-log/_lib/tsp-view';
import { BarInspector } from './_components/bar-inspector';
import { ChartControls, type ChartLayers, OhlcReadout } from './_components/chart-controls';
import { ChartCredit, ChartLegend } from './_components/chart-legend';
import { ChartStrip } from './_components/chart-strip';
import { ChartTabs } from './_components/chart-tabs';
import { MarkerTable } from './_components/marker-table';
import { PriceState } from './_components/price-state';
import { barOf, detectedBars, originOfBar, positionOf, stepBar } from './_lib/bar-navigation';
import { barHeading, barTooltipOf, markersByBar } from './_lib/bar-tooltip';
import {
	markerCounts,
	pipeMarkersOf,
	sortMarkers,
	sstMarkersOf,
	stampOf,
} from './_lib/chart-markers';
import { cycleMarkersOf } from './_lib/cycle-events';
import { ALL_CYCLES, familyOptions, passesFamily } from './_lib/cycle-family';
import { layerCounts, type MarkerLayer } from './_lib/marker-filter';
import { markerSlots } from './_lib/price-series';
import { INITIAL_WORKBENCH, readoutBar, workbenchReducer } from './_lib/tooltip-state';
import { chartSearchParams, chartUrlOptions, DEFAULT_TIMEFRAME } from './search-params';

const ROW_HEIGHT = { comfortable: 36, compact: 28 } as const;
const DEFAULT_LAYERS: ChartLayers = { volume: true, sst: true, pipe: true, cycle: true };
const CHART_SKELETON = 'h-[560px] w-full';

/** lightweight-charts touches `window` and canvas: client only (ADR 0008). */
const PriceChart = dynamic(
	() => import('./_components/price-chart').then((module) => module.PriceChart),
	{ ssr: false, loading: () => <Skeleton className={CHART_SKELETON} /> },
);

const Inspector = memo(BarInspector);
const Markers = memo(MarkerTable);

/** Keys typed into a field never drive the chart. */
function isTyping(target: EventTarget | null): boolean {
	return (
		target instanceof HTMLInputElement ||
		target instanceof HTMLTextAreaElement ||
		target instanceof HTMLSelectElement ||
		(target instanceof HTMLElement && target.isContentEditable)
	);
}

/**
 * Chart page, a detection workbench (D28 on top of D23 / D24 / D27): real candles of one chart over
 * the selected trading-day range with two detection lanes under them (Cycle events; SST and PIPE
 * records), a toolbar with the live OHLCV readout and the layer pills, a hover card (stage 1), a
 * docked inspector of the pinned bar (stage 2) and the marker table (stage 3, also the accessible
 * fallback). Every record stays reachable in the inspector and the table whatever the toggles,
 * the Cycle filter or the price feed do.
 */
export function ChartClient() {
	const [url, setUrl] = useQueryStates(chartSearchParams, chartUrlOptions);
	const chart: ChartId = url.chart ?? 'peth';
	const tf: CandleTimeframe = url.tf ?? DEFAULT_TIMEFRAME;
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	const zones = useSstZones();
	// The lookup can sit in the client cache while the server HTML was built without it (see use-active-range).
	const hydrated = useIsHydrated();
	// Zone 1 only (the candles and the pipeline have no zone): the first listed zone is never the default.
	const zone = hydrated && zones.data ? DEFAULT_ZONE : undefined;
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
	const [state, dispatch] = useReducer(workbenchReducer, INITIAL_WORKBENCH);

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
		// The Chart plots every row next to its candle by clock time, so it keeps the carry rows (D41 hides them in the lists).
		const data = buildTspData(
			pipeline.data.byChart,
			index,
			{ from: range.start, to: range.end },
			{ carry: 'list' },
		);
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

	const bars = useMemo(() => candles.data?.candles ?? [], [candles.data]);
	const families = useMemo(() => familyOptions(markers ?? []), [markers]);
	const family = families.some((option) => option.value === url.cycle)
		? (url.cycle ?? ALL_CYCLES)
		: ALL_CYCLES;
	const byBar = useMemo(() => markersByBar(markers ?? [], tf), [markers, tf]);
	const laneByBar = useMemo(
		() =>
			markersByBar(
				(markers ?? []).filter(
					(marker) => layers[marker.kind] && passesFamily(marker, family),
				),
				tf,
			),
		[markers, tf, layers, family],
	);
	const detected = useMemo(() => detectedBars(byBar), [byBar]);
	const candleByTime = useMemo(
		() => new Map<number, PairCandle>(bars.map((candle) => [candle.time, candle])),
		[bars],
	);
	const candleAt = useCallback((time: number) => candleByTime.get(time) ?? null, [candleByTime]);
	/** First and last slot of the loaded view (candles and records): an origin outside it cannot be pinned. */
	const loaded = useMemo(() => {
		const slots = [
			...bars.map((candle) => candle.time as number),
			...markerSlots(markers ?? [], tf),
		];
		return {
			first: slots.reduce((low, time) => Math.min(low, time), Number.POSITIVE_INFINITY),
			last: slots.reduce((high, time) => Math.max(high, time), Number.NEGATIVE_INFINITY),
		};
	}, [bars, markers, tf]);
	const canJump = useCallback(
		(bar: number) => bar >= loaded.first && bar <= loaded.last,
		[loaded],
	);

	// A new chart, candle size or range drops the hovered and the pinned bar. Keyed on the request,
	// not on the arrival of its response: a bar pinned while the candles still load stays pinned.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the inputs are the reset triggers.
	useEffect(() => {
		dispatch({ type: 'reset' });
	}, [chart, tf, range?.start, range?.end]);

	const pinned = state.pinned;
	const prev = stepBar(detected, pinned, -1);
	const next = stepBar(detected, pinned, 1);
	const pin = useCallback((time: number) => dispatch({ type: 'pin', time }), []);
	const goPrev = useCallback(() => {
		if (prev !== null) pin(prev);
	}, [prev, pin]);
	const goNext = useCallback(() => {
		if (next !== null) pin(next);
	}, [next, pin]);
	const unpin = useCallback(() => dispatch({ type: 'unpin' }), []);

	const workbenchRef = useRef<HTMLDivElement>(null);
	// `[` / `]` step the bars with records (never while typing in a field). Escape unpins only when
	// the focus is in the workbench or nowhere, so closing another overlay keeps the pin.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.key === '[') goPrev();
			else if (event.key === ']') goNext();
			else if (event.key === 'Escape' && !event.defaultPrevented) {
				const target = event.target as Node | null;
				const inside =
					target === document.body ||
					(target !== null && workbenchRef.current?.contains(target));
				if (inside) unpin();
			}
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	}, [goPrev, goNext, unpin]);

	const barOfMarker = useCallback((marker: ChartMarker) => barOf(marker.ms, tf), [tf]);
	const chartRef = useRef<HTMLElement>(null);
	const pickMarker = useCallback(
		(marker: ChartMarker) => {
			const bar = barOf(marker.ms, tf);
			if (bar === null) return;
			pin(bar);
			const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
			chartRef.current?.scrollIntoView({
				behavior: still ? 'auto' : 'smooth',
				block: 'nearest',
			});
		},
		[tf, pin],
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
	const hasPrice = bars.length > 0;
	const counts = useMemo(() => (markers ? markerCounts(markers) : null), [markers]);
	const tableCounts = useMemo(() => layerCounts(markers ?? []), [markers]);
	const rangeText = range ? rangeLabel(range) : '';
	const label =
		range && counts
			? `Chart ${chart}, ${rangeText}, times in ET, ${bars.length} candles of ${tf} min, ${counts.sst} SST, ${counts.pipe} PIPE and ${counts.cycle} Cycle markers`
			: `Chart ${chart}`;

	const pinnedRecords = useMemo(
		() => (pinned === null ? [] : (byBar.get(pinned) ?? [])),
		[pinned, byBar],
	);
	const pinnedCandle = pinned === null ? null : candleAt(pinned);
	const inspectorContent = useMemo(
		() =>
			pinned === null ? null : barTooltipOf(chart, pinned, tf, pinnedCandle, pinnedRecords),
		[chart, pinned, tf, pinnedCandle, pinnedRecords],
	);
	const pinnedEvents = [
		...new Set(
			pinnedRecords.filter((record) => record.kind === 'cycle').map((record) => record.text),
		),
	];
	const pinnedText =
		pinned === null
			? null
			: `${barHeading(chart, pinned, tf)}${pinnedEvents.length > 0 ? ` (${pinnedEvents.join(' ')})` : ''}`;
	// The strip names the origin of the PINNED bar (the hovered bar's origin is drawn in the chart).
	const pinnedOrigin = pinned === null ? null : originOfBar(pinnedRecords, pinned, tf);
	const originText = pinnedOrigin
		? `TpPdL${pinnedOrigin.origin.num === '' ? '' : ` #${pinnedOrigin.origin.num}`} · ${stampOf(pinnedOrigin.origin.ms) ?? pinnedOrigin.origin.clock} ET`
		: null;
	const readout = readoutBar(state);
	const readoutCandle = readout === null ? (bars.at(-1) ?? null) : candleAt(readout);
	const readoutTime = readout ?? readoutCandle?.time ?? null;
	const familyTitle = families.find((option) => option.value === family);
	const laneCycleCount = useMemo(
		() =>
			[...laneByBar.values()].reduce(
				(sum, list) => sum + list.filter((record) => record.kind === 'cycle').length,
				0,
			),
		[laneByBar],
	);
	const cycleTitle = !layers.cycle
		? 'Cycle events · layer off'
		: family === ALL_CYCLES
			? 'Cycle events'
			: `Cycle events · ${familyTitle?.label ?? family} · ${laneCycleCount} of ${counts?.cycle ?? 0}`;

	const onLayer = useCallback(
		(value: MarkerLayer) => void setUrl({ layer: value === 'all' ? null : value }),
		[setUrl],
	);
	const onQuery = useCallback(
		(value: string) => void setUrl({ q: value === '' ? null : value }),
		[setUrl],
	);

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
			<ZoneOneNote />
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
				<div ref={workbenchRef} className="flex flex-col gap-3">
					{pipeline.data ? <PipelineNotices data={pipeline.data} /> : null}
					<ChartControls
						timeframe={tf}
						onTimeframe={(value) =>
							void setUrl({ tf: value === DEFAULT_TIMEFRAME ? null : value })
						}
						show={layers}
						counts={counts}
						onToggle={(key) =>
							setLayers((current) => ({ ...current, [key]: !current[key] }))
						}
						hasPrice={hasPrice}
						onFit={() => setFitToken((value) => value + 1)}
						families={families}
						family={family}
						onFamily={(value) =>
							void setUrl({ cycle: value === ALL_CYCLES ? null : value })
						}
						readout={
							<OhlcReadout
								chart={chart}
								stamp={
									readoutTime === null ? null : barHeading(chart, readoutTime, tf)
								}
								candle={readoutCandle}
							/>
						}
					/>
					<ChartLegend chart={chart} />
					{/* Container query: the inspector docks right only when the content is 64rem wide or more (TelemetryDesk open or not). */}
					<div className="@container">
						<div className="flex flex-col items-stretch gap-3 @5xl:flex-row">
							<section
								ref={chartRef}
								aria-label={`Price and detection lanes of ${chart}`}
								className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card"
							>
								<ChartStrip
									pinned={pinnedText}
									origin={originText}
									markers={markers.length}
									candles={bars.length}
									onUnpin={unpin}
								/>
								{candles.isPending ? (
									<Skeleton className={CHART_SKELETON} />
								) : hasPrice ? (
									<PriceChart
										chart={chart}
										candles={bars}
										byBar={byBar}
										laneByBar={laneByBar}
										markers={markers}
										tf={tf}
										showVolume={layers.volume}
										greyTint={greyTint}
										cycleTitle={cycleTitle}
										cycleOn={layers.cycle}
										fitToken={fitToken}
										label={label}
										hover={state.hover}
										pinned={pinned}
										focus={state.focus}
										candleAt={candleAt}
										onHover={(hover) => dispatch({ type: 'move', hover })}
										onClickBar={(time) => dispatch({ type: 'click', time })}
									/>
								) : (
									<div className="p-3">
										<PriceState
											chart={chart}
											rangeText={rangeText}
											gapNote={
												range
													? (rangeGapOf(chart, range.start, range.end)
															?.note ?? null)
													: null
											}
											series={candles.data}
											error={candles.isError ? candles.error : null}
											onRetry={() => void candles.refetch()}
										/>
									</div>
								)}
							</section>
							<Inspector
								chart={chart}
								content={inspectorContent}
								candle={pinnedCandle}
								tf={tf}
								position={positionOf(detected, pinned)}
								detected={detected.length}
								canPrev={prev !== null}
								canNext={next !== null}
								onPrev={goPrev}
								onNext={goNext}
								onClose={unpin}
								onJump={pin}
								canJump={canJump}
							/>
						</div>
					</div>
					<ChartCredit />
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
					<Markers
						markers={markers}
						counts={tableCounts}
						layer={(url.layer ?? 'all') as MarkerLayer}
						query={url.q ?? ''}
						onLayer={onLayer}
						onQuery={onQuery}
						pinned={pinned}
						barOfMarker={barOfMarker}
						onPick={pickMarker}
						rowHeight={ROW_HEIGHT[density]}
						label={`Markers of ${chart}, ${rangeText}, times in ET`}
					/>
				</div>
			)}
		</>
	);
}
