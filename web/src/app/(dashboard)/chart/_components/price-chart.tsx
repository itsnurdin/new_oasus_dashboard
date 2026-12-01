'use client';

import {
	CandlestickSeries,
	ColorType,
	createChart,
	createSeriesMarkers,
	HistogramSeries,
	type IChartApi,
	type ISeriesApi,
	type ISeriesMarkersPluginApi,
	type Time,
	type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import type { ChartId } from '@/config/charts';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { type ChartColors, readChartColors } from '@/lib/chart-view/theme-colors';
import { chartTimeLabel } from '@/lib/chart-view/time-axis';
import type { CandleTimeframe } from '@/schemas/pairs';
import type { PairCandle } from '@/types/pairs';
import {
	markerSlots,
	toCandleData,
	toSeriesMarkers,
	toVolumeData,
	withWhitespaceSlots,
} from '../_lib/price-series';
import type { ChartLayers } from './chart-controls';

/**
 * Candle chart of one chart (lightweight-charts 5.3.0, ADR 0008). Client-only: the page loads it
 * with `next/dynamic` (`ssr: false`). `autoSize` sizes the canvas with the library's
 * ResizeObserver; the chart is removed on unmount. Times are chart seconds of the ET clock, so the
 * axis and the crosshair show the ET clock as stored (D19). Colours come from the design tokens,
 * converted to rgb at runtime and re-applied on every theme change.
 */
const PRICE_SCALE_ID = 'right';
const VOLUME_SCALE_ID = 'volume';
const VOLUME_MARGINS = { top: 0.8, bottom: 0 } as const;
const PRICE_MARGINS = { top: 0.1, bottom: 0.25 } as const;

interface Handles {
	readonly chart: IChartApi;
	readonly candles: ISeriesApi<'Candlestick', Time>;
	readonly volume: ISeriesApi<'Histogram', Time>;
	readonly markers: ISeriesMarkersPluginApi<Time>;
}

function themeOptions(colors: ChartColors) {
	return {
		layout: {
			background: { type: ColorType.Solid, color: colors.surface },
			textColor: colors.muted,
			fontFamily: colors.font,
			attributionLogo: true,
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

export interface PriceChartProps {
	readonly chart: ChartId;
	readonly candles: readonly PairCandle[];
	readonly markers: readonly ChartMarker[];
	readonly tf: CandleTimeframe;
	readonly show: ChartLayers;
	readonly greyTint: boolean;
	/** Bumped by "Reset zoom". */
	readonly fitToken: number;
	readonly label: string;
}

export function PriceChart({
	chart,
	candles,
	markers,
	tf,
	show,
	greyTint,
	fitToken,
	label,
}: PriceChartProps) {
	const containerRef = useRef<HTMLElement>(null);
	const [handles, setHandles] = useState<Handles | null>(null);
	const [colors, setColors] = useState<ChartColors | null>(null);

	// Create once; remove on unmount.
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;
		const initial = readChartColors();
		const api = createChart(container, {
			autoSize: true,
			...themeOptions(initial),
			localization: { timeFormatter: (time: Time) => chartTimeLabel(time as UTCTimestamp) },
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
		const markerApi = createSeriesMarkers(candleSeries, []);
		setHandles({ chart: api, candles: candleSeries, volume: volumeSeries, markers: markerApi });
		setColors(initial);
		return () => {
			setHandles(null);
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

	useEffect(() => {
		if (!handles || !colors) return;
		handles.candles.setData(
			withWhitespaceSlots(toCandleData(candles), markerSlots(markers, tf)),
		);
		handles.volume.setData(toVolumeData(candles, colors));
	}, [handles, colors, candles, markers, tf]);

	useEffect(() => {
		handles?.volume.applyOptions({ visible: show.volume });
	}, [handles, show.volume]);

	useEffect(() => {
		if (!handles || !colors) return;
		handles.markers.setMarkers(
			toSeriesMarkers(markers, tf, colors, { sst: show.sst, pipe: show.pipe, greyTint }),
		);
	}, [handles, colors, markers, tf, show.sst, show.pipe, greyTint]);

	// Fit on a new chart, candle size, data set or "Reset zoom".
	const fitKey = `${chart}|${tf}|${candles.length}|${candles[0]?.time ?? ''}|${fitToken}`;
	useEffect(() => {
		if (handles && fitKey) handles.chart.timeScale().fitContent();
	}, [handles, fitKey]);

	return (
		<figure
			ref={containerRef}
			aria-label={label}
			data-slot="price-chart"
			className="relative m-0 h-[420px] w-full overflow-hidden rounded-2xl border border-border bg-card"
		/>
	);
}
