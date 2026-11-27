import type { ChartId } from '@/config/charts';
import { bucketStartMs } from './candles';

export type MarkerKind = 'sst' | 'pipe';

/**
 * One story record on the chart: an sst record (SST circle) or a pipeline transaction row (PIPE
 * diamond). `ms` is null when the stored time does not parse: the record is then listed in the
 * marker table only, never dropped. `text` is the token text exactly as stored.
 */
export interface ChartMarker {
	readonly id: string;
	readonly kind: MarkerKind;
	readonly ms: number | null;
	readonly chart: ChartId;
	/** ISO trading day the record belongs to, '' when unknown. */
	readonly tradingDay: string;
	/** `peth · 7-8 Sep · 2026-09-08 02:55 ET`: title, aria-label and data-ref (context on every row). */
	readonly ref: string;
	/** Verbatim story action (sst) or action / entry / exit text (pipe). */
	readonly text: string;
	/** Verbatim status (sst) or AQ text (pipe); '' when none. */
	readonly detail?: string;
	/** Pipeline row of a chart that is not in Prezone yet (neutral marker). */
	readonly grey: boolean;
}

export interface MarkerBucket {
	readonly startMs: number;
	readonly sst: readonly ChartMarker[];
	readonly pipe: readonly ChartMarker[];
}

/** Groups the placeable markers by bar of `tfMs`; ascending by bar, input order kept inside a bar. */
export function bucketMarkers(markers: readonly ChartMarker[], tfMs: number): MarkerBucket[] {
	const map = new Map<number, { sst: ChartMarker[]; pipe: ChartMarker[] }>();
	for (const marker of markers) {
		if (marker.ms === null) continue;
		const start = bucketStartMs(marker.ms, tfMs);
		const entry = map.get(start) ?? { sst: [], pipe: [] };
		entry[marker.kind].push(marker);
		map.set(start, entry);
	}
	return [...map.entries()]
		.sort(([a], [b]) => a - b)
		.map(([startMs, entry]) => ({ startMs, sst: entry.sst, pipe: entry.pipe }));
}

/** What is drawn at one place: one or more bars' markers merged because they are too close. */
export interface MarkerCluster {
	readonly kind: MarkerKind;
	/** Pixel x of the first bar of the cluster. */
	readonly x: number;
	readonly fromMs: number;
	readonly toMs: number;
	readonly markers: readonly ChartMarker[];
	readonly count: number;
}

/**
 * Zoomed-out aggregation: bars whose markers would sit closer than `minGapPx` merge into one
 * cluster that shows the count. Every marker lands in exactly one cluster; none is hidden.
 */
export function clusterBuckets(
	buckets: readonly MarkerBucket[],
	kind: MarkerKind,
	xOf: (ms: number) => number,
	minGapPx: number,
): MarkerCluster[] {
	const clusters: MarkerCluster[] = [];
	let lastX = Number.NEGATIVE_INFINITY;
	for (const bucket of buckets) {
		const list = bucket[kind];
		if (list.length === 0) continue;
		const x = xOf(bucket.startMs);
		const open = clusters[clusters.length - 1];
		if (open && x - lastX < minGapPx) {
			const markers = [...open.markers, ...list];
			clusters[clusters.length - 1] = {
				...open,
				toMs: bucket.startMs,
				markers,
				count: markers.length,
			};
			continue;
		}
		clusters.push({
			kind,
			x,
			fromMs: bucket.startMs,
			toMs: bucket.startMs,
			markers: list,
			count: list.length,
		});
		lastX = x;
	}
	return clusters;
}

const MARKER_OFFSET = 11;
const MARKER_EDGE = 9;

/**
 * Vertical anchor of a marker: SST above the high of the bar, PIPE below the low, kept inside the
 * plot. Without a price series (`bar` null) the two kinds use two fixed lanes.
 */
export function markerY(
	kind: MarkerKind,
	bar: { readonly highY: number; readonly lowY: number } | null,
	plotH: number,
): number {
	if (bar === null) return kind === 'sst' ? plotH * 0.35 : plotH * 0.65;
	const raw = kind === 'sst' ? bar.highY - MARKER_OFFSET : bar.lowY + MARKER_OFFSET;
	return Math.min(plotH - MARKER_EDGE, Math.max(MARKER_EDGE, raw));
}

/** The point closest to (x, y) within `radius` px, or null. */
export function nearestHit<T extends { readonly x: number; readonly y: number }>(
	points: readonly T[],
	x: number,
	y: number,
	radius: number,
): T | null {
	let best: T | null = null;
	let bestDistance = radius * radius;
	for (const point of points) {
		const distance = (point.x - x) ** 2 + (point.y - y) ** 2;
		if (distance <= bestDistance) {
			best = point;
			bestDistance = distance;
		}
	}
	return best;
}
