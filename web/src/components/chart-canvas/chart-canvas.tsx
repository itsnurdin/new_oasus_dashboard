'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChartId } from '@/config/charts';
import {
	aggregateCandles,
	bucketStartMs,
	type Candle,
	type Timeframe,
} from '@/lib/chart-view/candles';
import {
	bucketMarkers,
	type ChartMarker,
	clusterBuckets,
	type MarkerCluster,
	markerY,
	nearestHit,
} from '@/lib/chart-view/markers';
import { formatPrice, paddedRange, priceToY, yToPrice } from '@/lib/chart-view/scales';
import { DAY_MS, MINUTE_MS } from '@/lib/chart-view/time-axis';
import {
	fitViewport,
	msAtX,
	panBy,
	type ViewLimits,
	type Viewport,
	xAtMs,
	zoomAt,
} from '@/lib/chart-view/viewport';
import { cn } from '@/lib/utils';
import { type Drawing, geometryOf, type PlacedCluster, paintScene, type Scene } from './draw';
import { MarkerTooltip } from './marker-tooltip';
import { readChartTheme } from './theme';

export type ChartTool = 'cursor' | 'trend' | 'hline';

export interface ChartIndicators {
	readonly ma: boolean;
	readonly ema: boolean;
	readonly volume: boolean;
	readonly sst: boolean;
	readonly pipe: boolean;
}

export interface ChartCanvasProps {
	readonly chart: ChartId;
	/** M15 candles; empty when no price series exists (markers then sit on two lanes). */
	readonly candles: readonly Candle[];
	readonly markers: readonly ChartMarker[];
	readonly timeframe: Timeframe;
	readonly indicators: ChartIndicators;
	readonly tool: ChartTool;
	/** The selected trading-day range as clock-as-UTC ms (an ET clock, never converted, D19); it is fitted on load and shaded. */
	readonly window: { readonly fromMs: number; readonly toMs: number };
	readonly drawings: readonly Drawing[];
	readonly onAddDrawing: (drawing: Drawing) => void;
	/** Changes when the viewer asks for "Reset zoom": the view is fitted to the window again. */
	readonly fitToken: number;
	/** Accessible name: chart, range, bar count, marker counts. */
	readonly label: string;
	readonly className?: string;
}

const MARKER_GAP = { sst: 14, pipe: 13 } as const;
const MAX_VIEW_DAYS = 60;

interface Tip {
	readonly cluster: MarkerCluster;
	readonly x: number;
	readonly y: number;
	readonly pinned: boolean;
}

/**
 * TradingView-style canvas: HiDPI, ResizeObserver, theme redraw, wheel zoom, drag pan, pinch,
 * crosshair, last price, volume pane, MA / EMA, selected-range band, trend / horizontal line tools.
 * All view logic (scales, ticks, bucketing, hit test) is pure and lives in `lib/chart-view`.
 * Markers: SST circle and PIPE diamond in the pair colour; a crowded zoom level aggregates with a
 * count instead of hiding anything.
 */
export function ChartCanvas(props: ChartCanvasProps) {
	const { chart, candles, markers, timeframe, window: win, className } = props;
	const tfMs = timeframe * MINUTE_MS;
	const bars = useMemo(() => aggregateCandles(candles, timeframe), [candles, timeframe]);
	const barByMs = useMemo(() => new Map(bars.map((bar) => [bar.ms, bar])), [bars]);
	const buckets = useMemo(() => bucketMarkers(markers, tfMs), [markers, tfMs]);

	const wrapRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const live = useRef({ ...props, bars, barByMs, buckets, tfMs });
	live.current = { ...props, bars, barByMs, buckets, tfMs };
	const vpRef = useRef<Viewport | null>(null);
	const mouseRef = useRef<{ x: number; y: number } | null>(null);
	const draftRef = useRef<Drawing | null>(null);
	const dragRef = useRef<{ x: number; vp: Viewport; moved: boolean } | null>(null);
	const pinchRef = useRef<{ dist: number; vp: Viewport } | null>(null);
	const pointers = useRef(new Map<number, { x: number; y: number }>());
	const placedRef = useRef<readonly PlacedCluster[]>([]);
	const themeRef = useRef(readChartTheme(chart));
	const sizeRef = useRef({ w: 0, h: 0 });
	const rafRef = useRef(0);
	const fitSig = useRef('');
	const [tip, setTip] = useState<Tip | null>(null);
	// The scene reads the hover cluster from a ref, so paint/schedule keep a stable identity and the
	// size effect (which clears the bitmap) does not re-run on every tooltip change.
	const tipRef = useRef<Tip | null>(null);
	tipRef.current = tip;
	const pinnedRef = useRef(false);
	const [ohlc, setOhlc] = useState<Candle | null>(null);

	const limitsOf = useCallback((plotW: number): ViewLimits => {
		const cur = live.current;
		const first = cur.bars[0]?.ms ?? cur.window.fromMs;
		const last = cur.bars[cur.bars.length - 1]?.ms ?? cur.window.toMs;
		return {
			minMsPerPx: cur.tfMs / 40,
			maxMsPerPx: (MAX_VIEW_DAYS * DAY_MS) / Math.max(plotW, 1),
			dataFromMs: Math.min(cur.window.fromMs, first),
			dataToMs: Math.max(cur.window.toMs, last + cur.tfMs),
		};
	}, []);

	const sceneOf = useCallback((): Scene | null => {
		const cur = live.current;
		const { w, h } = sizeRef.current;
		const vp = vpRef.current;
		if (w === 0 || h === 0 || !vp) return null;
		const geo = geometryOf(w, h, cur.bars.length > 0, cur.indicators.volume);
		const fromMs = vp.rightMs - geo.plotW * vp.msPerPx;
		const visible = cur.bars.filter(
			(bar) => bar.ms + cur.tfMs >= fromMs && bar.ms <= vp.rightMs,
		);
		const lastBar = cur.bars[cur.bars.length - 1] ?? null;
		const source = visible.length > 0 ? visible : lastBar ? [lastBar] : [];
		const range =
			source.length > 0
				? paddedRange(
						Math.min(...source.map((b) => b.low)),
						Math.max(...source.map((b) => b.high)),
					)
				: null;
		const placed: PlacedCluster[] = [];
		for (const kind of ['sst', 'pipe'] as const) {
			if (!cur.indicators[kind]) continue;
			const clusters = clusterBuckets(
				cur.buckets,
				kind,
				(ms) => xAtMs(vp, geo.plotW, ms + cur.tfMs / 2),
				MARKER_GAP[kind],
			);
			for (const cluster of clusters) {
				const x = xAtMs(vp, geo.plotW, cluster.fromMs + cur.tfMs / 2);
				if (x < -16 || x > geo.plotW + 16) continue;
				const bar = cur.barByMs.get(cluster.fromMs);
				const anchor =
					range && bar
						? {
								highY: priceToY(bar.high, range, geo.priceH),
								lowY: priceToY(bar.low, range, geo.priceH),
							}
						: null;
				placed.push({ cluster, x, y: markerY(kind, anchor, geo.priceH) });
			}
		}
		placedRef.current = placed;
		const tip = tipRef.current;
		const hover =
			tip &&
			placed.find(
				(item) =>
					item.cluster.kind === tip.cluster.kind &&
					item.cluster.fromMs === tip.cluster.fromMs,
			);
		const draft = draftRef.current;
		return {
			geo,
			theme: themeRef.current,
			vp,
			tfMs: cur.tfMs,
			bars: cur.bars,
			range,
			showMa: cur.indicators.ma,
			showEma: cur.indicators.ema,
			showVolume: cur.indicators.volume,
			band: cur.window,
			placed,
			drawings: draft ? [...cur.drawings, draft] : cur.drawings,
			mouse: mouseRef.current,
			hover: hover ?? null,
			lastBar,
		};
	}, []);

	const paint = useCallback(() => {
		rafRef.current = 0;
		const canvas = canvasRef.current;
		const ctx = canvas?.getContext('2d');
		const scene = sceneOf();
		if (!canvas || !ctx || !scene) return;
		const dpr = window.devicePixelRatio || 1;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		paintScene(ctx, scene);
	}, [sceneOf]);

	const schedule = useCallback(() => {
		if (rafRef.current === 0) rafRef.current = requestAnimationFrame(paint);
	}, [paint]);

	const plotWOf = useCallback(
		() =>
			geometryOf(sizeRef.current.w, sizeRef.current.h, live.current.bars.length > 0, false)
				.plotW,
		[],
	);

	const fitView = useCallback(() => {
		const plotW = plotWOf();
		if (plotW <= 0) return;
		vpRef.current = fitViewport(
			live.current.window.fromMs,
			live.current.window.toMs,
			plotW,
			limitsOf(plotW),
		);
		schedule();
	}, [limitsOf, plotWOf, schedule]);

	// Size, HiDPI and theme.
	useEffect(() => {
		const wrap = wrapRef.current;
		const canvas = canvasRef.current;
		if (!wrap || !canvas) return;
		const resize = () => {
			const rect = wrap.getBoundingClientRect();
			const dpr = window.devicePixelRatio || 1;
			sizeRef.current = { w: Math.floor(rect.width), h: Math.floor(rect.height) };
			canvas.width = Math.round(rect.width * dpr);
			canvas.height = Math.round(rect.height * dpr);
			if (!vpRef.current) fitView();
			schedule();
		};
		const observer = new ResizeObserver(resize);
		observer.observe(wrap);
		const refreshTheme = () => {
			themeRef.current = readChartTheme(live.current.chart);
			schedule();
		};
		const mutation = new MutationObserver(refreshTheme);
		mutation.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['class', 'style', 'data-theme'],
		});
		const media = matchMedia('(prefers-color-scheme: dark)');
		media.addEventListener('change', refreshTheme);
		resize();
		return () => {
			observer.disconnect();
			mutation.disconnect();
			media.removeEventListener('change', refreshTheme);
			if (rafRef.current) cancelAnimationFrame(rafRef.current);
			rafRef.current = 0;
		};
	}, [fitView, schedule]);

	// Refit when the chart, the timeframe or the range changes; recolour when the chart changes.
	const sig = `${chart}|${timeframe}|${win.fromMs}|${win.toMs}|${props.fitToken}`;
	useEffect(() => {
		themeRef.current = readChartTheme(chart);
		if (fitSig.current !== sig) {
			fitSig.current = sig;
			pinnedRef.current = false;
			setTip(null);
			fitView();
		}
		schedule();
	}, [sig, chart, fitView, schedule]);

	// Any other input change repaints.
	// biome-ignore lint/correctness/useExhaustiveDependencies: these props are the repaint triggers
	useEffect(() => {
		schedule();
	}, [bars, buckets, props.indicators, props.drawings, tip, schedule]);

	// Wheel zoom needs a non-passive listener to stop the page from scrolling.
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const onWheel = (event: WheelEvent) => {
			const vp = vpRef.current;
			if (!vp) return;
			event.preventDefault();
			const plotW = plotWOf();
			const x = event.clientX - canvas.getBoundingClientRect().left;
			vpRef.current = zoomAt(
				vp,
				plotW,
				x,
				event.deltaY < 0 ? 1 / 1.12 : 1.12,
				limitsOf(plotW),
			);
			schedule();
		};
		canvas.addEventListener('wheel', onWheel, { passive: false });
		return () => canvas.removeEventListener('wheel', onWheel);
	}, [limitsOf, plotWOf, schedule]);

	const local = (event: React.PointerEvent) => {
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	};

	const dataAt = (x: number, y: number) => {
		const vp = vpRef.current;
		const scene = sceneOf();
		if (!vp || !scene?.range) return null;
		return {
			ms: msAtX(vp, scene.geo.plotW, x),
			price: yToPrice(y, scene.range, scene.geo.priceH),
		};
	};

	const hitAt = (x: number, y: number) => {
		const radius = matchMedia('(pointer: coarse)').matches ? 22 : 10;
		return nearestHit(
			placedRef.current.map((item) => ({ ...item })),
			x,
			y,
			radius,
		);
	};

	function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
		const p = local(event);
		event.currentTarget.setPointerCapture(event.pointerId);
		pointers.current.set(event.pointerId, p);
		const vp = vpRef.current;
		if (!vp) return;
		if (pointers.current.size === 2) {
			const [a, b] = [...pointers.current.values()];
			pinchRef.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, vp };
			dragRef.current = null;
			return;
		}
		const tool = live.current.tool;
		const point = dataAt(p.x, p.y);
		if (tool !== 'cursor' && point) {
			if (tool === 'hline') live.current.onAddDrawing({ kind: 'hline', a: point, b: point });
			else draftRef.current = { kind: 'trend', a: point, b: point };
			schedule();
			return;
		}
		dragRef.current = { x: p.x, vp, moved: false };
	}

	function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
		const p = local(event);
		if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, p);
		mouseRef.current = p;
		const plotW = plotWOf();
		const limits = limitsOf(plotW);
		const pinch = pinchRef.current;
		if (pinch && pointers.current.size === 2) {
			const [a, b] = [...pointers.current.values()];
			const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
			vpRef.current = zoomAt(pinch.vp, plotW, (a.x + b.x) / 2, pinch.dist / dist, limits);
		} else if (dragRef.current) {
			const drag = dragRef.current;
			if (Math.abs(p.x - drag.x) > 3) drag.moved = true;
			vpRef.current = panBy(drag.vp, plotW, p.x - drag.x, limits);
		} else if (draftRef.current) {
			const point = dataAt(p.x, p.y);
			if (point) draftRef.current = { ...draftRef.current, b: point };
		}
		if (!pinnedRef.current && !dragRef.current && !pinch) {
			const hit = hitAt(p.x, p.y);
			setTip((current) => {
				if (!hit) return current ? null : current;
				const same =
					current &&
					current.cluster.kind === hit.cluster.kind &&
					current.cluster.fromMs === hit.cluster.fromMs;
				return same ? current : { cluster: hit.cluster, x: hit.x, y: hit.y, pinned: false };
			});
		}
		const vp = vpRef.current;
		if (vp && live.current.bars.length > 0) {
			const start = bucketStartMs(msAtX(vp, plotW, p.x), live.current.tfMs);
			const bar = live.current.barByMs.get(start) ?? null;
			setOhlc((current) => (current?.ms === bar?.ms ? current : bar));
		}
		schedule();
	}

	function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
		const p = local(event);
		pointers.current.delete(event.pointerId);
		if (pointers.current.size < 2) pinchRef.current = null;
		const drag = dragRef.current;
		dragRef.current = null;
		const draft = draftRef.current;
		draftRef.current = null;
		if (draft && Math.abs(draft.a.ms - draft.b.ms) > 1) live.current.onAddDrawing(draft);
		if (drag && !drag.moved) {
			const hit = hitAt(p.x, p.y);
			if (hit) {
				const pin = !(
					pinnedRef.current &&
					tip?.cluster.fromMs === hit.cluster.fromMs &&
					tip.cluster.kind === hit.cluster.kind
				);
				pinnedRef.current = pin;
				setTip({ cluster: hit.cluster, x: hit.x, y: hit.y, pinned: pin });
			} else {
				pinnedRef.current = false;
				setTip(null);
			}
		}
		schedule();
	}

	function onPointerLeave(event: React.PointerEvent<HTMLCanvasElement>) {
		pointers.current.delete(event.pointerId);
		mouseRef.current = null;
		if (!pinnedRef.current) setTip(null);
		schedule();
	}

	function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
		const vp = vpRef.current;
		if (!vp) return;
		const plotW = plotWOf();
		const limits = limitsOf(plotW);
		if (event.key === 'ArrowLeft') vpRef.current = panBy(vp, plotW, plotW * 0.15, limits);
		else if (event.key === 'ArrowRight')
			vpRef.current = panBy(vp, plotW, -plotW * 0.15, limits);
		else if (event.key === '+' || event.key === '=')
			vpRef.current = zoomAt(vp, plotW, plotW / 2, 1 / 1.25, limits);
		else if (event.key === '-') vpRef.current = zoomAt(vp, plotW, plotW / 2, 1.25, limits);
		else if (event.key === 'Home' || event.key === '0') fitView();
		else if (event.key === 'Escape') {
			pinnedRef.current = false;
			setTip(null);
		} else return;
		event.preventDefault();
		schedule();
	}

	const shown = ohlc ?? bars[bars.length - 1] ?? null;
	const up = shown ? shown.close >= shown.open : true;

	return (
		<div
			ref={wrapRef}
			data-slot="chart-canvas"
			data-chart={chart}
			className={cn(
				'relative h-[clamp(420px,62vh,640px)] w-full overflow-hidden rounded-xl border border-border bg-card',
				className,
			)}
		>
			<canvas
				ref={canvasRef}
				role="img"
				aria-label={props.label}
				aria-describedby="chart-canvas-hint"
				tabIndex={0}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerCancel={onPointerUp}
				onPointerLeave={onPointerLeave}
				onKeyDown={onKeyDown}
				style={{ touchAction: 'pan-y' }}
				className="absolute inset-0 block size-full cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
			/>
			<p id="chart-canvas-hint" className="sr-only">
				Arrow keys pan, plus and minus zoom, Home fits the range, Escape closes a pinned
				tooltip. The marker table below the chart lists every record.
			</p>
			{shown ? (
				<div
					data-slot="chart-legend"
					className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-card px-3 py-1.5 font-mono text-xs tabular-nums"
				>
					<b className="font-sans">{chart}</b>
					{(['open', 'high', 'low', 'close'] as const).map((key) => (
						<span key={key} className={up ? 'text-success' : 'text-destructive'}>
							{key[0].toUpperCase()} {formatPrice(shown[key])}
						</span>
					))}
					<span className="text-muted-foreground">Vol {shown.volume ?? '—'}</span>
				</div>
			) : null}
			{tip ? (
				<MarkerTooltip
					cluster={tip.cluster}
					x={tip.x}
					y={tip.y}
					pinned={tip.pinned}
					boundsW={sizeRef.current.w}
				/>
			) : null}
		</div>
	);
}
