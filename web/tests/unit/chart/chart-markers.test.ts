import { describe, expect, it } from 'vitest';
import {
	markerCounts,
	pipeMarkersOf,
	sortMarkers,
	sstMarkersOf,
} from '@/app/(dashboard)/chart/_lib/chart-markers';
import { cycleMarkersOf } from '@/app/(dashboard)/chart/_lib/cycle-events';
import { buildTspData } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';
import { chartOfSstPair, hasFixtures, pipelineRows, septSstRows } from '../lib/oracle-fixtures';

describe('sstMarkersOf', () => {
	const records = [
		{
			id: 1,
			timestamp: '2026-09-08T02:55:00+00:00',
			story_action: 'FSP #Set=1',
			status: '#tSP-1',
		},
		{ id: 2, timestamp: 'garbled', story_action: null, status: null },
	];
	const markers = sstMarkersOf('fxeth', records);

	it('keeps every record, one marker each', () => {
		expect(markers).toHaveLength(2);
	});
	it('carries chart, trading day and date + time in the ref', () => {
		expect(markers[0]).toMatchObject({
			kind: 'sst',
			chart: 'fxeth',
			tradingDay: '2026-09-08',
			ref: 'fxeth · 7-8 Sep · 2026-09-08 02:55 ET',
			text: 'FSP #Set=1',
			detail: '#tSP-1',
			grey: false,
		});
		expect(markers[0].ms).toBe(Date.UTC(2026, 8, 8, 2, 55));
	});
	it('keeps an unparseable record without a time and says so in the ref', () => {
		expect(markers[1].ms).toBeNull();
		expect(markers[1].ref).toContain('garbled');
		expect(markers[1].ref).toContain('unparsed time');
	});
	it('never uses UTC in a label', () => {
		expect(markers.every((marker) => !marker.ref.includes('UTC'))).toBe(true);
	});
});

describe('markerCounts', () => {
	it('splits placed and unplaced by kind', () => {
		const list = sstMarkersOf('peth', [
			{ id: 1, timestamp: '2026-09-08 01:00:00', story_action: 'a', status: null },
			{ id: 2, timestamp: 'x', story_action: 'b', status: null },
		]);
		expect(markerCounts(list)).toEqual({ sst: 2, pipe: 0, cycle: 0, unplaced: 1 });
	});
	it('counts cycle markers', () => {
		const list = cycleMarkersOf(
			'peth',
			[{ id: 'peth#1', cells: { time: '2026-09-08 01:00:00', MR: 'MCEND', MC_id: 'a' } }],
			{ from: '2026-09-08', to: '2026-09-08' },
		);
		expect(markerCounts(list)).toEqual({ sst: 0, pipe: 0, cycle: 1, unplaced: 0 });
	});
});

describe('sortMarkers', () => {
	it('orders one minute sst < cycle < pipe, then id', () => {
		const base = {
			ms: 1,
			chart: 'peth' as const,
			tradingDay: '',
			ref: '',
			text: '',
			grey: false,
		};
		const list = [
			{ ...base, id: 'pipe#1', kind: 'pipe' as const },
			{ ...base, id: 'cycle#2', kind: 'cycle' as const },
			{ ...base, id: 'cycle#1', kind: 'cycle' as const },
			{ ...base, id: 'sst#1', kind: 'sst' as const },
		];
		expect(sortMarkers(list).map((m) => m.id)).toEqual([
			'sst#1',
			'cycle#1',
			'cycle#2',
			'pipe#1',
		]);
	});
});

describe.skipIf(!hasFixtures)('oracle: Sept 2026 fixtures', () => {
	const sst = septSstRows();
	const prezone = createPrezoneIndex(
		sst.map((entry) => ({
			chart: chartOfSstPair(entry.pair),
			timestamp: entry.timestamp,
			detectionZone: entry.detection_zone,
		})),
	);
	const sept = Object.fromEntries(
		CHART_IDS.map((chart) => [
			chart,
			pipelineRows(chart).map((entry, index) => ({
				id: `${chart}#${index}`,
				cells: { ...entry } as Record<string, string>,
			})),
		]),
	) as Record<ChartId, PipelineRow[]>;

	it('Set Story 8 Sep: 58 sst markers split 9 / 13 / 14 / 5 / 12 / 5', () => {
		const perChart = CHART_IDS.map(
			(chart) =>
				sstMarkersOf(
					chart,
					sst.filter((entry) => chartOfSstPair(entry.pair) === chart),
				).filter((marker) => marker.tradingDay === '2026-09-08').length,
		);
		expect(perChart).toEqual([9, 13, 14, 5, 12, 5]);
	});

	it('Sept holds 889 sst markers in total, none dropped', () => {
		const total = CHART_IDS.reduce(
			(sum, chart) =>
				sum +
				sstMarkersOf(
					chart,
					sst.filter((entry) => chartOfSstPair(entry.pair) === chart),
				).length,
			0,
		);
		expect(total).toBe(889);
	});

	it('8 Sep: 455 pipe markers over all charts, none of them grey', () => {
		const data = buildTspData(sept, prezone, { from: '2026-09-08', to: '2026-09-08' });
		const markers = CHART_IDS.flatMap((chart) => pipeMarkersOf(chart, data.rows));
		expect(markers).toHaveLength(455);
		expect(markers.filter((marker) => marker.grey)).toHaveLength(0);
		expect(new Set(markers.map((marker) => marker.id)).size).toBe(455);
		expect(markers.every((marker) => marker.ref.includes('ET'))).toBe(true);
	});
});
