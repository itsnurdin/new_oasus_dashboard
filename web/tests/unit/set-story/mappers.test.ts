import { describe, expect, it } from 'vitest';
import { DEFAULT_ZONE_NAME } from '@/lib/trading-day';
import type { SstGrouped } from '@/schemas/sst';
import {
	DEFAULT_ZONE,
	defaultZoneOf,
	latestDayOf,
	sortRecordsAsc,
	toSetStoryCharts,
	toTradingDayOptions,
	toZoneOptions,
} from '@/services/sst/mappers';

function rec(id: number, timestamp: string) {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: null,
		type: null,
		detection_zone: null,
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

describe('sortRecordsAsc', () => {
	it('sorts timestamp ASC then id ASC without mutating the input', () => {
		const input = [
			rec(3, '2026-09-08T02:55:00+00:00'),
			rec(1, '2026-09-08T02:55:00+00:00'),
			rec(2, '2026-09-07T22:00:00+00:00'),
		];
		expect(sortRecordsAsc(input).map((entry) => entry.id)).toEqual([2, 1, 3]);
		expect(input.map((entry) => entry.id)).toEqual([3, 1, 2]);
	});
});

describe('toSetStoryCharts', () => {
	const grouped: SstGrouped = {
		success: true,
		pairs_count: 3,
		data: [
			{
				pair: 'fx-ethusd',
				zone: 'Zone 1',
				status: '#dePrio',
				count: 1,
				records: [rec(5, '2026-09-08T02:55:00Z')],
			},
			{
				pair: 'mystery-pair',
				zone: 'Zone 1',
				status: 'None',
				count: 1,
				records: [rec(9, '2026-09-08T03:00:00Z')],
			},
			{
				pair: 'poly-ethusd',
				zone: 'Zone 1',
				status: 'None',
				count: 2,
				records: [rec(2, '2026-09-08T05:00:00Z'), rec(1, '2026-09-08T01:00:00Z')],
			},
		],
	};

	it('returns the six charts in fixed order, empty ones included, then unknown pairs', () => {
		const charts = toSetStoryCharts(grouped);
		expect(charts.map((entry) => entry.key)).toEqual([
			'peth',
			'pbtc',
			'fxeth',
			'fxbtc',
			'aeth',
			'abtc',
			'pair:mystery-pair',
		]);
		expect(charts[1]).toMatchObject({ pair: 'poly-btcusd', records: [], latestStatus: 'None' });
		expect(charts[2].latestStatus).toBe('#dePrio');
		expect(charts[6].records.map((entry) => entry.id)).toEqual([9]);
	});

	it('reverses the API DESC order to ASC', () => {
		expect(toSetStoryCharts(grouped)[0].records.map((entry) => entry.id)).toEqual([1, 2]);
	});

	it('keeps two groups of the same chart as two cards with unique keys', () => {
		const twice: SstGrouped = {
			...grouped,
			data: [
				...grouped.data,
				{
					pair: 'FX-ETHUSD',
					zone: 'Zone 1',
					status: 'None',
					count: 1,
					records: [rec(7, '2026-09-08T04:00:00Z')],
				},
			],
		};
		const keys = toSetStoryCharts(twice).map((entry) => entry.key);
		expect(new Set(keys).size).toBe(keys.length);
		expect(keys.filter((key) => key.startsWith('fxeth'))).toHaveLength(2);
	});
});

describe('lookups', () => {
	it('lists valid trading days newest first with "D-1 to D" labels', () => {
		const options = toTradingDayOptions({
			success: true,
			dates: ['2026-09-01', '2026-09-08', 'bad', '2026-09-08', '2026-09-01'],
		});
		expect(options).toEqual([
			{ day: '2026-09-08', label: '7-8 Sep' },
			{ day: '2026-09-01', label: '31 Aug-1 Sep' },
		]);
		expect(latestDayOf(options)).toBe('2026-09-08');
		expect(latestDayOf([])).toBeUndefined();
	});

	it('hides the empty zone and defaults to Zone 1', () => {
		const zones = toZoneOptions({
			success: true,
			zones: [
				{ zone: 'Zone 2', count: 3 },
				{ zone: '', count: 1 },
				{ zone: 'Zone 1', count: 1160 },
			],
		});
		expect(zones.map((entry) => entry.zone)).toEqual(['Zone 1', 'Zone 2']);
		expect(defaultZoneOf(zones)).toBe('Zone 1');
		expect(defaultZoneOf([{ zone: 'Zone 3', count: 1 }])).toBe('Zone 3');
		expect(defaultZoneOf([])).toBe('Zone 1');
	});

	it('lists Zone 2 after Zone 1 and sorts zone names numerically (Zone 10 after Zone 2)', () => {
		const zones = toZoneOptions({
			success: true,
			zones: [
				{ zone: 'Zone 10', count: 1 },
				{ zone: 'Zone 2', count: 42 },
				{ zone: 'Zone 1', count: 1160 },
			],
		});
		expect(zones).toEqual([
			{ zone: 'Zone 1', count: 1160 },
			{ zone: 'Zone 2', count: 42 },
			{ zone: 'Zone 10', count: 1 },
		]);
	});

	it('Zone 1 stays the default whenever it is listed; Zone 2 alone is the default of a Zone-2-only table', () => {
		expect(
			defaultZoneOf([
				{ zone: 'Zone 1', count: 1 },
				{ zone: 'Zone 2', count: 2 },
			]),
		).toBe('Zone 1');
		expect(defaultZoneOf([{ zone: 'Zone 2', count: 2 }])).toBe('Zone 2');
		expect(DEFAULT_ZONE).toBe(DEFAULT_ZONE_NAME);
	});
});

describe('legacy zone "" records (D10, nothing hide)', () => {
	it('keeps a zone "" record inside its chart next to the Zone 1 records, both with their ids', () => {
		const legacy = { ...rec(55, '2025-05-02T00:40:00Z'), zone: '', status: 'iWinner-1' };
		const grouped: SstGrouped = {
			success: true,
			pairs_count: 1,
			data: [
				{
					pair: 'fx-btcusd',
					zone: 'Zone 1',
					status: 'None',
					count: 2,
					records: [rec(56, '2025-05-02T01:00:00Z'), legacy],
				},
			],
		};
		const card = toSetStoryCharts(grouped).find((entry) => entry.key === 'fxbtc');
		expect(card?.records.map((entry) => entry.id)).toEqual([55, 56]);
		expect(card?.records[0].zone).toBe('');
		expect(card?.records[0].status).toBe('iWinner-1');
	});
});
