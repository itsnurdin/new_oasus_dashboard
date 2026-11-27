import { describe, expect, it } from 'vitest';
import {
	bucketMarkers,
	type ChartMarker,
	clusterBuckets,
	markerY,
	nearestHit,
} from '@/lib/chart-view/markers';
import { clockMs, MINUTE_MS } from '@/lib/chart-view/time-axis';

const t = (clock: string) => clockMs(clock) as number;
const marker = (id: string, kind: 'sst' | 'pipe', clock: string): ChartMarker => ({
	id,
	kind,
	ms: t(clock),
	chart: 'peth',
	tradingDay: '2026-09-08',
	ref: `peth · 7-8 Sep · ${clock} ET`,
	text: id,
	grey: false,
});

describe('bucketMarkers', () => {
	it('groups by bar and keeps every record, kind apart', () => {
		const list = [
			marker('a', 'sst', '2026-09-08 02:55:00'),
			marker('b', 'sst', '2026-09-08 02:55:30'),
			marker('c', 'pipe', '2026-09-08 02:56:00'),
			marker('d', 'pipe', '2026-09-08 03:20:00'),
		];
		const buckets = bucketMarkers(list, 15 * MINUTE_MS);
		expect(buckets.map((b) => b.startMs)).toEqual([
			t('2026-09-08 02:45:00'),
			t('2026-09-08 03:15:00'),
		]);
		expect(buckets[0].sst.map((m) => m.id)).toEqual(['a', 'b']);
		expect(buckets[0].pipe.map((m) => m.id)).toEqual(['c']);
		expect(buckets.flatMap((b) => [...b.sst, ...b.pipe])).toHaveLength(4);
	});
	it('ignores markers without a time (they live in the table only)', () => {
		const unplaced: ChartMarker = { ...marker('x', 'sst', '2026-09-08 02:55:00'), ms: null };
		expect(bucketMarkers([unplaced], 15 * MINUTE_MS)).toEqual([]);
	});
});

describe('clusterBuckets', () => {
	const many = Array.from({ length: 40 }, (_, i) =>
		marker(
			`p${i}`,
			'pipe',
			`2026-09-08 0${Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}:00`,
		),
	);
	const buckets = bucketMarkers(many, 15 * MINUTE_MS);
	it('never drops a marker when zoomed out: it aggregates with a count', () => {
		const xOf = (ms: number) => ((ms - t('2026-09-08 00:00:00')) / (60 * MINUTE_MS)) * 2; // 2 px per hour
		const clusters = clusterBuckets(buckets, 'pipe', xOf, 14);
		expect(clusters.length).toBeLessThan(buckets.length);
		expect(clusters.reduce((sum, c) => sum + c.count, 0)).toBe(40);
		expect(clusters.flatMap((c) => c.markers)).toHaveLength(40);
	});
	it('keeps one cluster per bar when there is room', () => {
		const xOf = (ms: number) => ((ms - t('2026-09-08 00:00:00')) / MINUTE_MS) * 4;
		const clusters = clusterBuckets(buckets, 'pipe', xOf, 14);
		expect(clusters).toHaveLength(buckets.length);
		expect(clusters.every((c) => c.markers.length === 1 && c.count === 1)).toBe(true);
	});
	it('gives each cluster its first and last time', () => {
		const clusters = clusterBuckets(buckets, 'pipe', () => 0, 14);
		expect(clusters).toHaveLength(1);
		expect(clusters[0].fromMs).toBe(buckets[0].startMs);
		expect(clusters[0].toMs).toBe(buckets[buckets.length - 1].startMs);
	});
});

describe('markerY', () => {
	it('sits above the high (sst) and below the low (pipe) of a bar', () => {
		expect(markerY('sst', { highY: 100, lowY: 180 }, 400)).toBe(89);
		expect(markerY('pipe', { highY: 100, lowY: 180 }, 400)).toBe(191);
	});
	it('stays inside the plot', () => {
		expect(markerY('sst', { highY: 2, lowY: 30 }, 400)).toBe(9);
		expect(markerY('pipe', { highY: 100, lowY: 399 }, 400)).toBe(391);
	});
	it('uses two fixed lanes when there is no price', () => {
		expect(markerY('sst', null, 400)).toBeLessThan(markerY('pipe', null, 400));
	});
});

describe('nearestHit', () => {
	const points = [
		{ x: 10, y: 20, id: 'a' },
		{ x: 40, y: 20, id: 'b' },
		{ x: 42, y: 24, id: 'c' },
	];
	it('returns the closest point inside the radius', () => {
		expect(nearestHit(points, 41, 23, 10)?.id).toBe('c');
		expect(nearestHit(points, 11, 19, 10)?.id).toBe('a');
	});
	it('returns null when nothing is near', () => {
		expect(nearestHit(points, 200, 200, 10)).toBeNull();
		expect(nearestHit([], 0, 0, 10)).toBeNull();
	});
});
