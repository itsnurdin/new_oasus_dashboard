import { describe, expect, it } from 'vitest';
import { csvFileName } from '@/app/(dashboard)/set-story/_lib/csv';
import {
	applyFilters,
	recordMatches,
	type SetStoryFilters,
	zoneKindOf,
} from '@/app/(dashboard)/set-story/_lib/filters';
import { groupByMinute } from '@/app/(dashboard)/set-story/_lib/group-by-minute';
import { computeKpis } from '@/app/(dashboard)/set-story/_lib/stats';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

/** Zone 2 clock zones: PreZone 23:00-06:59, PostZone 07:00-22:59 (ET, as stored; D-56). Zone 1 stays the default. */
function record(id: number, timestamp: string, detection: string | null = null): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: detection,
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

const NONE: SetStoryFilters = { q: '', statuses: [], chart: 'all' };

describe('zoneKindOf: stored text first, else the clock of the dataset zone', () => {
	it.each([
		['2026-09-07T23:00:00Z', 'pre'],
		['2026-09-08T00:30:00Z', 'pre'],
		['2026-09-08T01:00:00Z', 'pre'],
		['2026-09-08T06:59:00Z', 'pre'],
		['2026-09-08T07:00:00Z', 'post'],
		['2026-09-08T16:59:00Z', 'post'],
	])('Zone 2 clock %s -> %s', (timestamp, kind) => {
		expect(zoneKindOf(record(1, timestamp), 'Zone 2')).toBe(kind);
	});

	it('17:00-22:59 is the extra time of Zone 2, a Postzone clock (D-56: no dead window)', () => {
		expect(zoneKindOf(record(1, '2026-09-07T17:00:00Z'), 'Zone 2')).toBe('post');
		expect(zoneKindOf(record(1, '2026-09-07T22:59:00Z'), 'Zone 2')).toBe('post');
		expect(zoneKindOf(record(1, '2026-09-07T22:59:00Z'), 'Zone 9')).toBeNull();
	});

	it('the stored detection_zone wins over the clock in both zones', () => {
		expect(zoneKindOf(record(1, '2026-09-08T03:00:00Z', 'Postzone'), 'Zone 2')).toBe('post');
		expect(zoneKindOf(record(1, '2026-09-08T09:00:00Z', 'Prezone'), 'Zone 2')).toBe('pre');
	});

	it('without a zone the Zone 1 clock applies (byte-identical default)', () => {
		expect(zoneKindOf(record(1, '2026-09-08T03:00:00Z'))).toBe('post');
		expect(zoneKindOf(record(1, '2026-09-08T03:00:00Z'), 'Zone 1')).toBe('post');
		expect(zoneKindOf(record(1, '2026-09-07T18:00:00Z'))).toBe('pre');
		// 03:00 is PreZone in Zone 2, PostZone in Zone 1
		expect(zoneKindOf(record(1, '2026-09-08T03:00:00Z'), 'Zone 2')).toBe('pre');
	});
});

describe('filters carry the dataset zone', () => {
	const early = record(1, '2026-09-08T03:00:00Z');
	const late = record(2, '2026-09-08T09:00:00Z');

	it('the Prezone pill uses the Zone 2 clock', () => {
		const pre = { ...NONE, zone: 'pre' as const, datasetZone: 'Zone 2' };
		expect(recordMatches(early, pre)).toBe(true);
		expect(recordMatches(late, pre)).toBe(false);
		const post = { ...NONE, zone: 'post' as const, datasetZone: 'Zone 2' };
		expect(recordMatches(early, post)).toBe(false);
		expect(recordMatches(late, post)).toBe(true);
	});

	it('the same pill on Zone 1 (no datasetZone) keeps the Zone 1 clock', () => {
		expect(recordMatches(early, { ...NONE, zone: 'post' })).toBe(true);
		expect(recordMatches(late, { ...NONE, zone: 'post' })).toBe(true);
	});

	it('applyFilters passes the dataset zone through', () => {
		const charts = toSetStoryCharts({
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'fx-ethusd',
					zone: 'Zone 2',
					status: null,
					count: 2,
					records: [early, late],
				},
			],
		});
		const visible = applyFilters(charts, { ...NONE, zone: 'pre', datasetZone: 'Zone 2' });
		expect(
			visible.find((entry) => entry.entry.chart?.id === 'fxeth')?.records.map((r) => r.id),
		).toEqual([1]);
	});
});

describe('computeKpis counts Prezone / Postzone with the dataset zone', () => {
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [
			{
				pair: 'fx-ethusd',
				zone: 'Zone 2',
				status: null,
				count: 4,
				records: [
					record(1, '2026-09-07T23:30:00Z'),
					record(2, '2026-09-08T03:00:00Z'),
					record(3, '2026-09-08T07:00:00Z'),
					record(4, '2026-09-08T16:59:00Z'),
				],
			},
		],
	});

	it('Zone 2: 2 pre, 2 post', () => {
		const kpis = computeKpis(charts, 4, '2026-09-08', 'Zone 2');
		expect([kpis.pre, kpis.post, kpis.total]).toEqual([2, 2, 4]);
	});

	it('Zone 1 default reads the same clock as before: 03:00 .. 16:59 are Postzone, 23:30 Prezone', () => {
		const kpis = computeKpis(charts, 4, '2026-09-08');
		expect([kpis.pre, kpis.post]).toEqual([1, 3]);
	});
});

describe('groupByMinute zone', () => {
	const records = [
		record(1, '2026-09-07T23:00:00Z'),
		record(2, '2026-09-08T06:59:00Z'),
		record(3, '2026-09-08T07:00:00Z'),
	];

	it('labels the Zone 2 minutes PreZone / PreZone / PostZone', () => {
		expect(groupByMinute(records, 'Zone 2').map((row) => row.zone)).toEqual([
			'PreZone',
			'PreZone',
			'PostZone',
		]);
	});

	it('keeps the Zone 1 labels without a zone', () => {
		expect(groupByMinute(records).map((row) => row.zone)).toEqual([
			'PreZone',
			'PostZone',
			'PostZone',
		]);
	});

	it('nothing dropped: one sub-row per record in Zone 2 too', () => {
		const rows = groupByMinute(records, 'Zone 2');
		expect(rows.reduce((sum, row) => sum + row.records.length, 0)).toBe(records.length);
	});
});

describe('csvFileName for Zone 2', () => {
	it('names the zone verbatim, sanitised', () => {
		expect(csvFileName('2026-09-08', 'Zone 2')).toBe('set-story_2026-09-08_Zone-2.csv');
		expect(csvFileName('2026-09-08', 'Zone 1')).toBe('set-story_2026-09-08_Zone-1.csv');
	});
});

describe('legacy empty-zone row inside a Zone 2 day (v1 `zone = ? OR zone = ""`, D10)', () => {
	// The API still serves the legacy row id 55 under every zone filter. At 20:00 ET it is in the Zone 2 extra time (D-56).
	const legacy = { ...record(55, '2026-09-07T20:00:00Z'), zone: '' };
	const charts = toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [
			{
				pair: 'fx-ethusd',
				zone: 'Zone 2',
				status: null,
				count: 2,
				records: [legacy, record(1, '2026-09-08T03:00:00Z')],
			},
		],
	});

	it('is kept in its chart (nothing hidden) and reads its clock as Postzone (D-56: no dead window)', () => {
		const eth = charts.find((entry) => entry.key === 'fxeth');
		expect(eth?.records.map((entry) => entry.id)).toEqual([55, 1]);
		expect(zoneKindOf(legacy, 'Zone 2')).toBe('post');
	});

	it('matches the Postzone pill only, and the minute row is PostZone (D-56)', () => {
		expect(recordMatches(legacy, { ...NONE, zone: 'pre', datasetZone: 'Zone 2' })).toBe(false);
		expect(recordMatches(legacy, { ...NONE, zone: 'post', datasetZone: 'Zone 2' })).toBe(true);
		expect(recordMatches(legacy, { ...NONE, datasetZone: 'Zone 2' })).toBe(true);
		expect(groupByMinute([legacy], 'Zone 2')[0].zone).toBe('PostZone');
	});
});
