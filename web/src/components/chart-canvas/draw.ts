import { type Candle, ema, sma } from '@/lib/chart-view/candles';
import type { MarkerCluster } from '@/lib/chart-view/markers';
import { formatPrice, niceTicks, type PriceRange, priceToY } from '@/lib/chart-view/scales';
import { timeTicks } from '@/lib/chart-view/time-axis';
import { type Viewport, xAtMs } from '@/lib/chart-view/viewport';
import type { ChartTheme } from './theme';

/** One drawing of the trend / horizontal line tools, anchored in time and price (not in pixels). */
export interface Drawing {
	readonly kind: 'trend' | 'hline';
	readonly a: { readonly ms: number; readonly price: number };
	readonly b: { readonly ms: number; readonly price: number };
}

export interface Geometry {
	readonly width: number;
	readonly height: number;
	readonly plotW: number;
	readonly axisW: number;
	readonly axisH: number;
	readonly priceH: number;
	readonly volumeH: number;
}

export interface PlacedCluster {
	readonly cluster: MarkerCluster;
	readonly x: number;
	readonly y: number;
}

export interface Scene {
	readonly geo: Geometry;
	readonly theme: ChartTheme;
	readonly vp: Viewport;
	readonly tfMs: number;
	readonly bars: readonly Candle[];
	readonly range: PriceRange | null;
	readonly showMa: boolean;
	readonly showEma: boolean;
	readonly showVolume: boolean;
	readonly band: { readonly fromMs: number; readonly toMs: number } | null;
	readonly placed: readonly PlacedCluster[];
	readonly drawings: readonly Drawing[];
	readonly mouse: { readonly x: number; readonly y: number } | null;
	readonly hover: PlacedCluster | null;
	readonly lastBar: Candle | null;
}

const AXIS_W = 64;
const AXIS_H = 24;

export function geometryOf(
	width: number,
	height: number,
	hasPrice: boolean,
	volume: boolean,
): Geometry {
	const axisW = hasPrice ? AXIS_W : 0;
	const volumeH = hasPrice && volume ? Math.round((height - AXIS_H) * 0.2) : 0;
	return {
		width,
		height,
		plotW: width - axisW,
		axisW,
		axisH: AXIS_H,
		priceH: height - AXIS_H - volumeH,
		volumeH,
	};
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
	ctx.beginPath();
	ctx.moveTo(x1, y1);
	ctx.lineTo(x2, y2);
	ctx.stroke();
}

function paintAxes(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { geo, theme, vp, range } = scene;
	ctx.font = `11px ${theme.font}`;
	ctx.textBaseline = 'middle';
	ctx.lineWidth = 1;
	if (range) {
		for (const price of niceTicks(range.lo, range.hi, 7)) {
			const y = Math.round(priceToY(price, range, geo.priceH)) + 0.5;
			ctx.strokeStyle = theme.line;
			line(ctx, 0, y, geo.plotW, y);
			ctx.fillStyle = theme.muted;
			ctx.textAlign = 'left';
			ctx.fillText(formatPrice(price), geo.plotW + 8, y);
		}
	}
	ctx.strokeStyle = theme.line;
	line(ctx, 0, geo.height - geo.axisH + 0.5, geo.width, geo.height - geo.axisH + 0.5);
	if (geo.axisW > 0) line(ctx, geo.plotW + 0.5, 0, geo.plotW + 0.5, geo.height);
	const fromMs = vp.rightMs - geo.plotW * vp.msPerPx;
	let lastLabelX = Number.NEGATIVE_INFINITY;
	ctx.textAlign = 'center';
	for (const tick of timeTicks(fromMs, vp.rightMs, 1 / vp.msPerPx, 80)) {
		const x = Math.round(xAtMs(vp, geo.plotW, tick.ms)) + 0.5;
		ctx.strokeStyle = theme.line;
		ctx.globalAlpha = tick.major ? 1 : 0.45;
		line(ctx, x, 0, x, geo.height - geo.axisH);
		ctx.globalAlpha = 1;
		if (x - lastLabelX >= 56 && x > 24 && x < geo.plotW - 24) {
			ctx.fillStyle = tick.major ? theme.ink : theme.muted;
			ctx.fillText(tick.label, x, geo.height - geo.axisH / 2);
			lastLabelX = x;
		}
	}
}

function paintCandles(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { geo, theme, vp, bars, range, tfMs } = scene;
	if (!range) return;
	const barPx = tfMs / vp.msPerPx;
	const body = Math.max(1, barPx * 0.62);
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, geo.plotW, geo.priceH);
	ctx.clip();
	for (const bar of bars) {
		const x = Math.round(xAtMs(vp, geo.plotW, bar.ms + tfMs / 2)) + 0.5;
		if (x < -body || x > geo.plotW + body) continue;
		const color = bar.close >= bar.open ? theme.up : theme.down;
		ctx.strokeStyle = color;
		ctx.fillStyle = color;
		line(
			ctx,
			x,
			priceToY(bar.high, range, geo.priceH),
			x,
			priceToY(bar.low, range, geo.priceH),
		);
		if (barPx >= 2) {
			const top = priceToY(Math.max(bar.open, bar.close), range, geo.priceH);
			const bottom = priceToY(Math.min(bar.open, bar.close), range, geo.priceH);
			ctx.fillRect(
				Math.round(x - body / 2),
				top,
				Math.max(1, Math.round(body)),
				Math.max(1, bottom - top),
			);
		}
	}
	const path = (values: readonly (number | null)[], color: string, dash: number[]) => {
		ctx.strokeStyle = color;
		ctx.lineWidth = 1.6;
		ctx.setLineDash(dash);
		ctx.beginPath();
		let open = false;
		values.forEach((value, index) => {
			if (value === null) return;
			const x = xAtMs(vp, geo.plotW, bars[index].ms + tfMs / 2);
			const y = priceToY(value, range, geo.priceH);
			if (open) ctx.lineTo(x, y);
			else ctx.moveTo(x, y);
			open = true;
		});
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.lineWidth = 1;
	};
	if (scene.showMa) path(sma(bars, 20), theme.pair, []);
	if (scene.showEma) path(ema(bars, 50), theme.muted, [5, 4]);
	ctx.restore();
}

function paintVolume(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { geo, theme, vp, bars, tfMs } = scene;
	if (geo.volumeH === 0) return;
	const visible = bars.filter((bar) => {
		const x = xAtMs(vp, geo.plotW, bar.ms + tfMs / 2);
		return x >= 0 && x <= geo.plotW;
	});
	const peak = Math.max(1, ...visible.map((bar) => bar.volume ?? 0));
	const base = geo.height - geo.axisH;
	const width = Math.max(1, (tfMs / vp.msPerPx) * 0.72);
	ctx.globalAlpha = 0.35;
	for (const bar of visible) {
		const h = ((bar.volume ?? 0) / peak) * (geo.volumeH - 6);
		ctx.fillStyle = bar.close >= bar.open ? theme.up : theme.down;
		ctx.fillRect(xAtMs(vp, geo.plotW, bar.ms + tfMs / 2) - width / 2, base - h, width, h);
	}
	ctx.globalAlpha = 1;
}

function paintDrawings(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { geo, theme, vp, range, drawings } = scene;
	if (!range) return;
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, geo.plotW, geo.priceH);
	ctx.clip();
	ctx.strokeStyle = theme.ink;
	ctx.lineWidth = 1.6;
	for (const drawing of drawings) {
		const y1 = priceToY(drawing.a.price, range, geo.priceH);
		if (drawing.kind === 'hline') {
			ctx.setLineDash([6, 4]);
			line(ctx, 0, Math.round(y1) + 0.5, geo.plotW, Math.round(y1) + 0.5);
			ctx.setLineDash([]);
			continue;
		}
		const x1 = xAtMs(vp, geo.plotW, drawing.a.ms);
		const x2 = xAtMs(vp, geo.plotW, drawing.b.ms);
		const y2 = priceToY(drawing.b.price, range, geo.priceH);
		line(ctx, x1, y1, x2, y2);
		ctx.fillStyle = theme.surface;
		for (const [x, y] of [
			[x1, y1],
			[x2, y2],
		]) {
			ctx.beginPath();
			ctx.arc(x, y, 4, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
		}
	}
	ctx.restore();
	ctx.lineWidth = 1;
}

function paintMarkers(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { theme, placed, hover } = scene;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	for (const item of placed) {
		const { cluster, x, y } = item;
		const many = cluster.count > 1;
		const grey = cluster.markers.every((marker) => marker.grey);
		const focus = hover === item;
		ctx.lineWidth = focus ? 3 : 2;
		if (cluster.kind === 'sst') {
			ctx.beginPath();
			ctx.arc(x, y, many ? 8 : 5.5, 0, Math.PI * 2);
			ctx.fillStyle = theme.pair;
			ctx.strokeStyle = theme.surface;
			ctx.fill();
			ctx.stroke();
			if (many) {
				ctx.fillStyle = 'white';
				ctx.font = `bold 9px ${theme.font}`;
				ctx.fillText(String(cluster.count), x, y + 0.5);
			}
		} else {
			const r = many ? 8.5 : 5.5;
			ctx.beginPath();
			ctx.moveTo(x, y - r);
			ctx.lineTo(x + r, y);
			ctx.lineTo(x, y + r);
			ctx.lineTo(x - r, y);
			ctx.closePath();
			ctx.fillStyle = grey ? theme.notInPrezone : theme.surface;
			ctx.strokeStyle = theme.pair;
			ctx.fill();
			ctx.stroke();
			if (many) {
				ctx.fillStyle = grey ? 'white' : theme.ink;
				ctx.font = `bold 9px ${theme.font}`;
				ctx.fillText(String(cluster.count), x, y + 0.5);
			}
		}
	}
	ctx.lineWidth = 1;
}

function paintOverlay(ctx: CanvasRenderingContext2D, scene: Scene) {
	const { geo, theme, range, mouse, lastBar } = scene;
	ctx.font = `11px ${theme.font}`;
	ctx.textBaseline = 'middle';
	if (range && lastBar) {
		const y = Math.round(priceToY(lastBar.close, range, geo.priceH)) + 0.5;
		const color = lastBar.close >= lastBar.open ? theme.up : theme.down;
		ctx.setLineDash([2, 3]);
		ctx.strokeStyle = color;
		line(ctx, 0, y, geo.plotW, y);
		ctx.setLineDash([]);
		ctx.fillStyle = color;
		ctx.fillRect(geo.plotW, y - 10, geo.axisW, 20);
		ctx.fillStyle = 'white';
		ctx.textAlign = 'left';
		ctx.fillText(formatPrice(lastBar.close), geo.plotW + 8, y);
	}
	if (mouse && mouse.x < geo.plotW && mouse.y < geo.height - geo.axisH) {
		ctx.strokeStyle = theme.muted;
		ctx.setLineDash([4, 4]);
		line(ctx, Math.round(mouse.x) + 0.5, 0, Math.round(mouse.x) + 0.5, geo.height - geo.axisH);
		if (range) line(ctx, 0, Math.round(mouse.y) + 0.5, geo.plotW, Math.round(mouse.y) + 0.5);
		ctx.setLineDash([]);
	}
}

function paintLaneLabels(ctx: CanvasRenderingContext2D, scene: Scene) {
	if (scene.range) return;
	const { geo, theme } = scene;
	ctx.font = `10px ${theme.font}`;
	ctx.fillStyle = theme.muted;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('SST', 8, geo.priceH * 0.35 - 16);
	ctx.fillText('PIPE', 8, geo.priceH * 0.65 - 16);
}

/** Paints one frame. The canvas is already scaled for the device pixel ratio. */
export function paintScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
	const { geo, theme, vp, band } = scene;
	ctx.clearRect(0, 0, geo.width, geo.height);
	ctx.fillStyle = theme.surface;
	ctx.fillRect(0, 0, geo.width, geo.height);
	if (band) {
		const x0 = Math.max(0, xAtMs(vp, geo.plotW, band.fromMs));
		const x1 = Math.min(geo.plotW, xAtMs(vp, geo.plotW, band.toMs));
		if (x1 > x0) {
			ctx.globalAlpha = 0.1;
			ctx.fillStyle = theme.pair;
			ctx.fillRect(x0, 0, x1 - x0, geo.height - geo.axisH);
			ctx.globalAlpha = 1;
		}
	}
	paintAxes(ctx, scene);
	paintVolume(ctx, scene);
	paintCandles(ctx, scene);
	paintDrawings(ctx, scene);
	paintLaneLabels(ctx, scene);
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, geo.plotW, geo.height - geo.axisH);
	ctx.clip();
	paintMarkers(ctx, scene);
	ctx.restore();
	paintOverlay(ctx, scene);
}
