'use client';

import {
	CandlestickSeries,
	ColorType,
	createChart,
	HistogramSeries,
	type IChartApi,
	type IPaneApi,
	type ISeriesApi,
	type Logical,
	type MouseEventParams,
	type Time,
	type UTCTimestamp,
} from 'lightweight-charts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChartId } from '@/config/charts';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { type ChartColors, readChartColors } from '@/lib/chart-view/theme-colors';
import { chartTimeLabel } from '@/lib/chart-view/time-axis';
import type { CandleTimeframe } from '@/schemas/pairs';
import type { PairCandle } from '@/types/pairs';
import { type BarOrigin, originOfBar } from '../_lib/bar-navigation';
import { barHeading } from '../_lib/bar-tooltip';
import { stampOf } from '../_lib/chart-markers';
import { hoverSummaryOf } from '../_lib/hover-summary';
import { type LaneBar, layoutCyclePills, layoutDensity } from '../_lib/lane-layout';
import {
	markerSlots,
	originSlots,
	toCandleData,
	toVolumeData,
	withWhitespaceSlots,
} from '../_lib/price-series';
import type { BarHover } from '../_lib/tooltip-state';
import { HoverCard } from './bar-tooltip';
import { BarLines, CycleLane, DensityLane, type LaneBox, OriginBridge } from './detection-lanes';

/**
 * Candle chart of one chart with its detection lanes (lightweight-charts 5.3.0, ADR 0008; workbench
 * UX, D28). Pane 0 holds the clean candles (no series marker) and the volume overlay; panes 1 and 2
 * are empty panes kept for the Cycle lane and the SST / PIPE lane, drawn as a DOM overlay at the
 * x of each bar, so the crosshair, wheel zoom, drag pan and click work on the lanes too. Client
 * only: the page loads it with `next/dynamic` (`ssr: false`). Times are chart seconds of the ET
 * clock, so the axis and the crosshair show the ET clock as stored (D19). Colours come from the
 * design tokens, converted to rgb at runtime and re-applied on every theme change.
 */
const PRICE_SCALE_ID = 'right';
const VOLUME_SCALE_ID = 'volume';
const VOLUME_MARGINS = { top: 0.8, bottom: 0 } as const;
const PRICE_MARGINS = { top: 0.1, bottom: 0.25 } as const;
/**
 * Pane sizes as stretch factors (relative heights): about 400 / 82 / 52 px in the 560 px figure.
 * Stretch factors hold from the first layout on; a pixel `setHeight` before the chart has a size
 * is lost (seen in the e2e run: the lanes collapsed).
 */
const PRICE_STRETCH = 400;
const CYCLE_LANE_STRETCH = 82;
const DENSITY_LANE_STRETCH = 52;
/** Wait for a possible second click before a click pins (ms). */
const CLICK_DELAY_MS = 250;
/** Bars kept between a focused bar and the view edge before the view moves. */
const FOCUS_MARGIN = 3;

interface Handles {
	readonly chart: IChartApi;
	readonly candles: ISeriesApi<'Candlestick', Time>;
	readonly volume: ISeriesApi<'Histogram', Time>;
	readonly lanes: readonly [IPaneApi<Time>, IPaneApi<Time>];
}

interface Geometry {
	readonly plotTop: number;
	readonly plotHeight: number;
	readonly cycle: LaneBox;
	readonly density: LaneBox;
	readonly width: number;
	readonly height: number;
}

function themeOptions(colors: ChartColors) {
	return {
		layout: {
			background: { type: ColorType.Solid, color: colors.surface },
			textColor: colors.muted,
			fontFamily: colors.font,
			// The TradingView credit lives in the chart legend as a text link (D29); the license asks for
			// attribution, not for the in-canvas logo.
			attributionLogo: false,
			// The lane heights are owned by the stretch factors: no separator drag (it would leave the
			// lane overlay at stale pane positions until the next pan or zoom).
			panes: {
				enableResize: false,
				separatorColor: colors.line,
				separatorHoverColor: colors.line,
			},
		},
		grid: { vertLines: { color: colors.line }, horzLines: { color: colors.line } },
		rightPriceScale: { borderColor: colors.line },
		timeScale: { borderColor: colors.line },
		crosshair: {
			vertLine: { labelBackgroundColor: colors.ink },
			horzLine: { labelBackgroundColor: colors.ink },
		},
	} as const;
}

function candleColors(colors: ChartColors) {
	return {
		upColor: colors.up,
		downColor: colors.down,
		borderUpColor: colors.up,
		borderDownColor: colors.down,
		wickUpColor: colors.up,
		wickDownColor: colors.down,
	};
}

/** The box of a pane element relative to the figure, or null before the first layout. */
function boxOf(pane: IPaneApi<Time>, figure: DOMRect, width: number): LaneBox | null {
	const element = pane.getHTMLElement();
	if (!element) return null;
	const rect = element.getBoundingClientRect();
	return {
		top: rect.top - figure.top,
		left: rect.left - figure.left,
		width,
		height: rect.height,
	};
}

function measure(handles: Handles, figureElement: HTMLElement): Geometry | null {
	const figure = figureElement.getBoundingClientRect();
	const width = handles.chart.timeScale().width();
	const price = handles.chart.panes()[0];
	const priceBox = price ? boxOf(price, figure, width) : null;
	const cycle = boxOf(handles.lanes[0], figure, width);
	const density = boxOf(handles.lanes[1], figure, width);
	if (!priceBox || !cycle || !density) return null;
	return {
		plotTop: priceBox.top,
		plotHeight: density.top + density.height - priceBox.top,
		cycle,
		density,
		width: figure.width,
		height: figure.height,
	};
}

export interface PriceChartProps {
	readonly chart: ChartId;
	readonly candles: readonly PairCandle[];
	/** Every record, bucketed per bar (hover card, origin). */
	readonly byBar: ReadonlyMap<number, readonly ChartMarker[]>;
	/** The records the lanes draw (layer toggles and the cycle filter applied), bucketed per bar. */
	readonly laneByBar: ReadonlyMap<number, readonly ChartMarker[]>;
	/** Every marker (time slots for the lanes and the origins). */
	readonly markers: readonly ChartMarker[];
	readonly tf: CandleTimeframe;
	/** Dataset zone: the bar grid, the origin slots and the origin bar follow its day start. Absent = Zone 1. */
	readonly zone?: string;
	readonly showVolume: boolean;
	readonly greyTint: boolean;
	readonly cycleTitle: string;
	/** Cycle layer on: the TpPdL bridge lives in the Cycle lane and hides with it. */
	readonly cycleOn: boolean;
	/** Bumped by "Reset zoom". */
	readonly fitToken: number;
	readonly label: string;
	readonly hover: BarHover | null;
	readonly pinned: number | null;
	readonly focus: { readonly time: number; readonly seq: number } | null;
	readonly candleAt: (time: number) => PairCandle | null;
	readonly onHover: (hover: BarHover | null) => void;
	readonly onClickBar: (time: number | null) => void;
}

/** `TpPdL #6 · 22:12 ET` (`TpPdL · …` without a number) of a bar's origin. */
export function originLabel(origin: BarOrigin): string {
	const num = origin.origin.num === '' ? '' : ` #${origin.origin.num}`;
	const time = stampOf(origin.origin.ms)?.slice(11) ?? origin.origin.clock;
	const others = origin.others > 0 ? ` (+${origin.others})` : '';
	return `TpPdL${num} · ${time} ET${others}`;
}

export function PriceChart({
	chart,
	candles,
	byBar,
	laneByBar,
	markers,
	tf,
	zone,
	showVolume,
	greyTint,
	cycleTitle,
	cycleOn,
	fitToken,
	label,
	hover,
	pinned,
	focus,
	candleAt,
	onHover,
	onClickBar,
}: PriceChartProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const figureRef = useRef<HTMLElement>(null);
	const [handles, setHandles] = useState<Handles | null>(null);
	const [colors, setColors] = useState<ChartColors | null>(null);
	const [geometry, setGeometry] = useState<Geometry | null>(null);
	/** Grows on every pan, zoom or resize: the lanes re-read the bar coordinates. */
	const [viewSeq, setViewSeq] = useState(0);
	const hoverRef = useRef(onHover);
	const clickRef = useRef(onClickBar);
	// Read by the crosshair formatter, which is set once.
	const zoneRef = useRef(zone);
	hoverRef.current = onHover;
	clickRef.current = onClickBar;
	zoneRef.current = zone;

	// Create once; remove on unmount.
	useEffect(() => {
		const container = containerRef.current;
		const figure = figureRef.current;
		if (!container || !figure) return;
		const initial = readChartColors();
		const api = createChart(container, {
			autoSize: true,
			...themeOptions(initial),
			localization: {
				timeFormatter: (time: Time) =>
					chartTimeLabel(time as UTCTimestamp, zoneRef.current),
			},
			timeScale: {
				...themeOptions(initial).timeScale,
				timeVisible: true,
				secondsVisible: false,
			},
		});
		const candleSeries = api.addSeries(CandlestickSeries, candleColors(initial));
		api.priceScale(PRICE_SCALE_ID).applyOptions({ scaleMargins: PRICE_MARGINS });
		const volumeSeries = api.addSeries(HistogramSeries, {
			priceScaleId: VOLUME_SCALE_ID,
			priceFormat: { type: 'volume' },
			lastValueVisible: false,
			priceLineVisible: false,
		});
		api.priceScale(VOLUME_SCALE_ID).applyOptions({ scaleMargins: VOLUME_MARGINS });
		const cyclePane = api.addPane(true);
		const densityPane = api.addPane(true);
		api.panes()[0]?.setStretchFactor(PRICE_STRETCH);
		cyclePane.setStretchFactor(CYCLE_LANE_STRETCH);
		densityPane.setStretchFactor(DENSITY_LANE_STRETCH);
		const next: Handles = {
			chart: api,
			candles: candleSeries,
			volume: volumeSeries,
			lanes: [cyclePane, densityPane],
		};
		let frame = 0;
		const relayout = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				setGeometry(measure(next, figure));
				setViewSeq((value) => value + 1);
			});
		};
		const hoverOf = (param: MouseEventParams<Time>): BarHover | null => {
			if (param.time === undefined || param.point === undefined) return null;
			const rect = figure.getBoundingClientRect();
			const paneTop =
				param.paneIndex === undefined
					? 0
					: (api.panes()[param.paneIndex]?.getHTMLElement()?.getBoundingClientRect()
							.top ?? rect.top) - rect.top;
			return {
				time: param.time as number,
				x: param.point.x,
				y: param.point.y + paneTop,
				width: rect.width,
				height: rect.height,
			};
		};
		const onCrosshair = (param: MouseEventParams<Time>) => hoverRef.current(hoverOf(param));
		// A click pins after the double-click interval; a double-click (zoom reset) cancels it, so
		// resetting the zoom never replaces the pin.
		let clickTimer: ReturnType<typeof setTimeout> | undefined;
		const onClick = (param: MouseEventParams<Time>) => {
			const time = param.time === undefined ? null : (param.time as number);
			clearTimeout(clickTimer);
			clickTimer = setTimeout(() => clickRef.current(time), CLICK_DELAY_MS);
		};
		const onDoubleClick = () => {
			clearTimeout(clickTimer);
			api.timeScale().fitContent();
		};
		api.subscribeCrosshairMove(onCrosshair);
		api.subscribeClick(onClick);
		api.timeScale().subscribeVisibleLogicalRangeChange(relayout);
		api.timeScale().subscribeSizeChange(relayout);
		const resize = new ResizeObserver(relayout);
		resize.observe(container);
		container.addEventListener('dblclick', onDoubleClick);
		setHandles(next);
		setColors(initial);
		relayout();
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(clickTimer);
			resize.disconnect();
			setHandles(null);
			container.removeEventListener('dblclick', onDoubleClick);
			api.timeScale().unsubscribeVisibleLogicalRangeChange(relayout);
			api.timeScale().unsubscribeSizeChange(relayout);
			api.unsubscribeCrosshairMove(onCrosshair);
			api.unsubscribeClick(onClick);
			api.remove();
		};
	}, []);

	// Theme: re-read the tokens when the root class / style changes or the OS scheme flips.
	useEffect(() => {
		const refresh = () => setColors(readChartColors());
		const observer = new MutationObserver(refresh);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['class', 'style', 'data-theme'],
		});
		const media = matchMedia('(prefers-color-scheme: dark)');
		media.addEventListener('change', refresh);
		return () => {
			observer.disconnect();
			media.removeEventListener('change', refresh);
		};
	}, []);

	useEffect(() => {
		if (!handles || !colors) return;
		handles.chart.applyOptions(themeOptions(colors));
		handles.candles.applyOptions(candleColors(colors));
	}, [handles, colors]);

	// Candles plus a whitespace slot for every record and in-span origin without a candle.
	const seriesData = useMemo(() => {
		const data = toCandleData(candles);
		const slots = markerSlots(markers, tf, zone);
		const span = [...data.map((point) => point.time as number), ...slots];
		return withWhitespaceSlots(data, [...slots, ...originSlots(markers, tf, span, zone)]);
	}, [candles, markers, tf, zone]);

	useEffect(() => {
		if (!handles || !colors) return;
		handles.candles.setData(seriesData);
		handles.volume.setData(toVolumeData(candles, colors));
	}, [handles, colors, candles, seriesData]);

	useEffect(() => {
		handles?.volume.applyOptions({ visible: showVolume });
	}, [handles, showVolume]);

	// Fit on a new chart, candle size, data set or "Reset zoom".
	const fitKey = `${chart}|${tf}|${candles.length}|${candles[0]?.time ?? ''}|${fitToken}`;
	useEffect(() => {
		if (handles && fitKey) handles.chart.timeScale().fitContent();
	}, [handles, fitKey]);

	// Bring a bar pinned from outside the plot (table, Prev / Next, origin jump) into view.
	useEffect(() => {
		if (!handles || !focus) return;
		const index = seriesData.findIndex((point) => point.time === focus.time);
		if (index === -1) return;
		const scale = handles.chart.timeScale();
		const range = scale.getVisibleLogicalRange();
		if (!range) return;
		if (index >= range.from + FOCUS_MARGIN && index <= range.to - FOCUS_MARGIN) return;
		const half = (range.to - range.from) / 2;
		scale.setVisibleLogicalRange({
			from: (index - half) as Logical,
			to: (index + half) as Logical,
		});
	}, [handles, focus, seriesData]);

	const xOf = useCallback(
		(time: number): number | null =>
			handles?.chart.timeScale().timeToCoordinate(time as UTCTimestamp) ?? null,
		[handles],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: viewSeq re-reads the coordinates after a pan / zoom / resize.
	const lanes = useMemo(() => {
		if (!geometry) return null;
		const placed = (source: ReadonlyMap<number, readonly ChartMarker[]>, kind?: 'cycle') =>
			[...source].flatMap(([time, records]): LaneBar[] => {
				const own = kind ? records.filter((record) => record.kind === kind) : records;
				const x = xOf(time);
				return own.length === 0 || x === null ? [] : [{ time, x, records: own }];
			});
		return {
			pills: layoutCyclePills(placed(laneByBar, 'cycle'), geometry.cycle.width),
			density: layoutDensity(placed(laneByBar), geometry.density.width),
		};
	}, [geometry, laneByBar, xOf, viewSeq]);

	const active = hover?.time ?? pinned;
	const origin = active === null ? null : originOfBar(byBar.get(active) ?? [], active, tf, zone);
	const activeSet = useMemo(
		() =>
			new Set(
				[active, origin?.bar].filter((time): time is number => typeof time === 'number'),
			),
		[active, origin?.bar],
	);
	const plotWidth = geometry?.cycle.width ?? 0;
	/** x of a bar inside the plot, null when it is off-screen or has no slot. */
	const plotX = (time: number | null | undefined): number | null => {
		if (time === null || time === undefined) return null;
		const x = xOf(time);
		return x !== null && x >= 0 && x <= plotWidth ? x : null;
	};
	const pinnedX = plotX(pinned);
	const originX = plotX(origin?.bar);
	const activeX = plotX(active);
	/** Off-screen origins sit just outside the edge they lie beyond, so the bridge shows an arrow. */
	const bridgeFrom =
		originX ??
		(origin?.bar != null && active !== null && origin.bar < active ? -1 : plotWidth + 1);
	const hoverRecords = hover ? (byBar.get(hover.time) ?? []) : [];
	const hoverOrigin = hover ? originOfBar(hoverRecords, hover.time, tf, zone) : null;

	return (
		<figure
			ref={figureRef}
			aria-label={label}
			data-slot="price-chart"
			className="relative m-0 h-[560px] w-full overflow-hidden bg-card"
		>
			{/* z-0: own stacking context, so the lane overlays (z-10) paint above the chart canvases. */}
			<div ref={containerRef} className="absolute inset-0 z-0" />
			{geometry && lanes ? (
				<>
					<CycleLane
						box={geometry.cycle}
						pills={lanes.pills}
						chart={chart}
						active={activeSet}
						title={cycleTitle}
					/>
					<DensityLane
						box={geometry.density}
						marks={lanes.density}
						chart={chart}
						greyTint={greyTint}
					/>
					{cycleOn && origin && activeX !== null ? (
						<OriginBridge
							box={geometry.cycle}
							fromX={bridgeFrom}
							toX={activeX}
							label={originLabel(origin)}
						/>
					) : null}
					<BarLines
						top={geometry.plotTop}
						height={geometry.plotHeight}
						pinnedX={pinnedX}
						originX={originX}
					/>
				</>
			) : null}
			{hover && hoverRecords.length > 0 ? (
				<HoverCard
					chart={chart}
					heading={barHeading(chart, hover.time, tf, zone)}
					summary={hoverSummaryOf(hoverRecords)}
					candle={candleAt(hover.time)}
					origin={hoverOrigin ? originLabel(hoverOrigin) : null}
					point={{ x: hover.x, y: hover.y }}
					figure={{ width: hover.width, height: hover.height }}
				/>
			) : null}
		</figure>
	);
}
