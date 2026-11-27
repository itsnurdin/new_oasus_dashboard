/** Price-axis maths of the Chart page: nice steps, padded range, price <-> y, price text. */
export interface PriceRange {
	readonly lo: number;
	readonly hi: number;
}

/** 1, 2, 5 or 10 times a power of ten, close to `raw`. */
export function niceStep(raw: number): number {
	if (!(raw > 0) || !Number.isFinite(raw)) return 1;
	const magnitude = 10 ** Math.floor(Math.log10(raw));
	const fraction = raw / magnitude;
	const factor = fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10;
	return factor * magnitude;
}

/** About `target` round tick values inside [lo, hi]; empty for a flat or invalid range. */
export function niceTicks(lo: number, hi: number, target: number): number[] {
	if (!Number.isFinite(lo) || !Number.isFinite(hi) || !(hi > lo) || target < 1) return [];
	const step = niceStep((hi - lo) / target);
	const ticks: number[] = [];
	for (let value = Math.ceil(lo / step) * step; value <= hi; value += step) {
		ticks.push(Number(value.toPrecision(12)));
	}
	return ticks;
}

/** [low, high] with 9 % padding; a flat range gets a small band so the scale never divides by zero. */
export function paddedRange(low: number, high: number): PriceRange {
	const span = high - low;
	const pad = span > 0 ? span * 0.09 : Math.max(Math.abs(high) * 0.001, 1e-6);
	return { lo: low - pad, hi: high + pad };
}

export function priceToY(price: number, range: PriceRange, height: number): number {
	return height * (1 - (price - range.lo) / (range.hi - range.lo));
}

export function yToPrice(y: number, range: PriceRange, height: number): number {
	return range.hi - (y / height) * (range.hi - range.lo);
}

export function formatPrice(value: number): string {
	return value >= 10000 ? value.toFixed(1) : value.toFixed(2);
}
