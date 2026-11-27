/**
 * Horizontal view of the chart: the time at the right edge of the plot and the ms per pixel.
 * Pure: zoom keeps the time under the pointer fixed, pan moves by pixels, both clamp to limits.
 */
export interface Viewport {
	readonly rightMs: number;
	readonly msPerPx: number;
}

export interface ViewLimits {
	readonly minMsPerPx: number;
	readonly maxMsPerPx: number;
	readonly dataFromMs: number;
	readonly dataToMs: number;
}

export const xAtMs = (vp: Viewport, plotW: number, ms: number) =>
	plotW - (vp.rightMs - ms) / vp.msPerPx;
export const msAtX = (vp: Viewport, plotW: number, x: number) =>
	vp.rightMs - (plotW - x) * vp.msPerPx;

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

/** Keeps at least a quarter of the plot on data: the view can run a little past either end, no more. */
export function clampViewport(vp: Viewport, plotW: number, limits: ViewLimits): Viewport {
	const msPerPx = clamp(vp.msPerPx, limits.minMsPerPx, limits.maxMsPerPx);
	const span = plotW * msPerPx;
	const rightMs = clamp(
		vp.rightMs,
		limits.dataFromMs + span * 0.25,
		limits.dataToMs + span * 0.25,
	);
	return { rightMs, msPerPx };
}

/** Window [fromMs, toMs] fitted to the plot with a small margin on both sides. */
export function fitViewport(
	fromMs: number,
	toMs: number,
	plotW: number,
	limits: ViewLimits,
): Viewport {
	const usable = Math.max(plotW * 0.92, 1);
	const msPerPx = Math.max((toMs - fromMs) / usable, limits.minMsPerPx);
	const rightMs = toMs + plotW * 0.04 * msPerPx;
	return clampViewport({ rightMs, msPerPx }, plotW, limits);
}

/** Zoom by `factor` (< 1 zooms in) around pixel `anchorX`; the time under it stays put. */
export function zoomAt(
	vp: Viewport,
	plotW: number,
	anchorX: number,
	factor: number,
	limits: ViewLimits,
): Viewport {
	const anchorMs = msAtX(vp, plotW, anchorX);
	const msPerPx = clamp(vp.msPerPx * factor, limits.minMsPerPx, limits.maxMsPerPx);
	const rightMs = anchorMs + (plotW - anchorX) * msPerPx;
	return clampViewport({ rightMs, msPerPx }, plotW, limits);
}

/** Drag by `dxPx` pixels (positive = content moves right = earlier times come into view). */
export function panBy(vp: Viewport, plotW: number, dxPx: number, limits: ViewLimits): Viewport {
	return clampViewport({ ...vp, rightMs: vp.rightMs - dxPx * vp.msPerPx }, plotW, limits);
}
