import { describe, expect, it } from 'vitest';
import { CHARTS } from '@/config/charts';
import {
	ageLabelOf,
	freshnessAriaLabel,
	freshnessOf,
	freshnessOfCharts,
	isStale,
	STALE_AFTER_MS,
} from '@/lib/data-freshness';

/**
 * D52: data-freshness rule of the live page. Stale = the newest row is older than STALE_AFTER_MS
 * (strictly). Times are shown on the ET wall clock (D19, D28: IANA rules, never a fixed offset).
 */
const MIN = 60_000;
const at = (iso: string): number => Date.parse(iso);

describe('isStale', () => {
	it('is fresh at exactly the threshold and stale one millisecond later', () => {
		expect(isStale(STALE_AFTER_MS)).toBe(false);
		expect(isStale(STALE_AFTER_MS + 1)).toBe(true);
	});

	it('is fresh at age 0 and for a row ahead of the clock (negative age)', () => {
		expect(isStale(0)).toBe(false);
		expect(isStale(-5 * MIN)).toBe(false);
	});

	it('takes an explicit threshold', () => {
		expect(isStale(10 * MIN, 10 * MIN)).toBe(false);
		expect(isStale(10 * MIN + 1, 10 * MIN)).toBe(true);
	});
});

describe('ageLabelOf', () => {
	it.each([
		[-1, '<1 min'],
		[0, '<1 min'],
		[59_999, '<1 min'],
		[60_000, '1 min'],
		[59 * MIN + 59_999, '59 min'],
		[60 * MIN, '1 h 0 min'],
		[125 * MIN, '2 h 5 min'],
		[23 * 60 * MIN + 59 * MIN, '23 h 59 min'],
		[24 * 60 * MIN, '1 d 0 h'],
		[(3 * 24 + 4) * 60 * MIN + 30 * MIN, '3 d 4 h'],
	])('formats %d ms as "%s"', (ms, label) => {
		expect(ageLabelOf(ms)).toBe(label);
	});
});

describe('freshnessOf', () => {
	const NOW = at('2026-12-13T12:00:00Z'); // 07:00 ET (EST)

	it('is empty without rows', () => {
		expect(freshnessOf([], 'newyork', NOW)).toMatchObject({
			state: 'empty',
			newestEt: null,
			ageMs: null,
		});
	});

	it('is unreadable when no row time parses (the row is never dropped from the page)', () => {
		const result = freshnessOf([{ time: null }, { time: 'garbage' }], 'newyork', NOW);
		expect(result).toMatchObject({ state: 'unreadable', newestEt: null, ageMs: null });
	});

	it('is unknown before the clock is known (server render and first paint)', () => {
		const result = freshnessOf([{ time: '2026-12-12 16:55:00' }], 'newyork', null);
		expect(result).toMatchObject({
			state: 'unknown',
			newestEt: '2026-12-12 16:55',
			ageMs: null,
		});
	});

	it('picks the newest row whatever the row order', () => {
		const rows = [
			{ time: '2026-12-12 10:00:00' },
			{ time: '2026-12-12 16:55:00' },
			{ time: 'garbage' },
			{ time: '2026-12-11 23:59:00' },
		];
		expect(freshnessOf(rows, 'newyork', NOW).newestEt).toBe('2026-12-12 16:55');
	});

	it('reads the age against the ET clock (EST: 2026-12-13 07:00 ET minus 12-12 16:55 ET)', () => {
		const result = freshnessOf([{ time: '2026-12-12 16:55:00' }], 'newyork', NOW);
		expect(result.ageMs).toBe(14 * 60 * MIN + 5 * MIN);
		expect(result.state).toBe('stale');
		expect(result.ageLabel).toBe('14 h 5 min');
	});

	it('is fresh at the threshold and stale one second after', () => {
		const newest = '2026-12-13 06:00:00'; // 11:00Z
		const row = [{ time: newest }];
		const atLimit = at('2026-12-13T11:00:00Z') + STALE_AFTER_MS;
		expect(freshnessOf(row, 'newyork', atLimit).state).toBe('fresh');
		expect(freshnessOf(row, 'newyork', atLimit + 1000).state).toBe('stale');
	});

	it('clamps a row ahead of the clock to age 0, fresh', () => {
		const result = freshnessOf([{ time: '2026-12-13 08:00:00' }], 'newyork', NOW);
		expect(result).toMatchObject({ state: 'fresh', ageMs: 0 });
	});

	it('converts the Mexico (UTC-6) and Rio (UTC-3) variants to ET', () => {
		// 15:55 Mexico = 21:55Z = 16:55 EST
		expect(freshnessOf([{ time: '2026-12-12 15:55:00' }], 'mexico', NOW).newestEt).toBe(
			'2026-12-12 16:55',
		);
		// 18:55 Rio = 21:55Z = 16:55 EST
		expect(freshnessOf([{ time: '2026-12-12 18:55:00' }], 'rio', NOW).newestEt).toBe(
			'2026-12-12 16:55',
		);
	});

	it('follows the US DST rule by IANA zone, not a fixed offset (D28)', () => {
		// July: Mexico 10:00 = 16:00Z = 12:00 EDT
		expect(freshnessOf([{ time: '2026-07-01 10:00:00' }], 'mexico', NOW).newestEt).toBe(
			'2026-07-01 12:00',
		);
		// 2026-11-01 repeats 01:00-01:59 ET: the stored clock value is shown as stored
		expect(freshnessOf([{ time: '2026-11-01 01:30:00' }], 'newyork', NOW).newestEt).toBe(
			'2026-11-01 01:30',
		);
	});
});

describe('freshnessOfCharts', () => {
	it('returns one entry per chart in the fixed chart order, rows or not', () => {
		const NOW = at('2026-12-13T12:00:00Z');
		const byChart = Object.fromEntries(CHARTS.map((chart) => [chart.id, []])) as never;
		const result = freshnessOfCharts(byChart, 'newyork', NOW);
		expect(result.map((entry) => entry.chart)).toEqual(CHARTS.map((chart) => chart.id));
		expect(result.every((entry) => entry.state === 'empty')).toBe(true);
	});
});

describe('freshnessAriaLabel', () => {
	it('names chart, date and time (rule 10)', () => {
		const fresh = freshnessOf(
			[{ time: '2026-12-12 16:55:00' }],
			'newyork',
			at('2026-12-13T12:00:00Z'),
		);
		expect(freshnessAriaLabel('fxeth', fresh)).toBe(
			'chart · fxeth · 2026-12-12 16:55 ET · stale · 14 h 5 min old',
		);
	});

	it('says there is no row when the chart has none', () => {
		const empty = freshnessOf([], 'newyork', 1);
		expect(freshnessAriaLabel('peth', empty)).toBe('chart · peth · no live row');
	});

	it('omits the age before the clock is known', () => {
		const unknown = freshnessOf([{ time: '2026-12-12 16:55:00' }], 'newyork', null);
		expect(freshnessAriaLabel('abtc', unknown)).toBe('chart · abtc · 2026-12-12 16:55 ET');
	});
});
