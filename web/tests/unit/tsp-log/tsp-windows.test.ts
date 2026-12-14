import { describe, expect, it } from 'vitest';
import {
	isDePrio,
	isNonEgvaTspHolder,
	type SstPoint,
	tspWindowsOf,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';

let nextId = 1;
function point(
	chart: ChartId,
	clock: string,
	status: string | null,
	pips: number | null = null,
	storyAction: string | null = 'x',
): SstPoint {
	// Stored form of the API: ISO text with +00:00; the clock part is the ET clock as stored (D19).
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips,
		aqNum: null,
		storyAction,
	};
}

describe('status tokens', () => {
	it.each([
		['#tSP-2', true],
		['#tSP-1 #shadowVoid', true],
		['#tSP', true],
		['#tSP #5', true],
		['eGVA #tSP-2', false],
		['eGVA #tSP', false],
		['#eGVA', false],
		['#iSP', false],
		['#dePrio', false],
		['#isoeGVA #dePrio', false],
		['None', false],
		['', false],
		[null, false],
	])('non-eGVA tSP holder of %j is %s', (status, expected) => {
		expect(isNonEgvaTspHolder(status)).toBe(expected);
	});

	it.each([
		['#dePrio', true],
		['#dePrio #iSP', true],
		['#isoeGVA #dePrio', true],
		['dePrio #2 iSP-cC', true],
		['#tSP-2', false],
		['None', false],
		[null, false],
	])('dePrio of %j is %s', (status, expected) => {
		expect(isDePrio(status)).toBe(expected);
	});
});

describe('tspWindowsOf', () => {
	it('closes the window at the first later dePrio of the same chart, inclusive', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-11-24 01:41', '#tSP-2', 8.4),
			point('peth', '2026-11-24 01:49', 'None'),
			point('peth', '2026-11-24 02:08', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			chart: 'peth',
			day: '2026-11-24',
			open: '2026-11-24 01:41',
			close: '2026-11-24 02:08',
			closedBy: 'dePrio',
			openStatus: '#tSP-2',
			closeStatus: '#dePrio',
		});
	});

	it('excludes an eGVA holder and lists nothing for it', () => {
		const windows = tspWindowsOf([
			point('aeth', '2026-11-24 01:14', 'eGVA #tSP-1', 8.9),
			point('aeth', '2026-11-24 03:00', '#dePrio'),
		]);
		expect(windows).toEqual([]);
	});

	it('includes #tSP-N #shadowVoid as a non-eGVA holder', () => {
		const windows = tspWindowsOf([
			point('pbtc', '2026-09-08 02:55', '#tSP-4 #shadowVoid', 18.1),
			point('pbtc', '2026-09-08 04:48', '#dePrio'),
		]);
		expect(windows.map((entry) => entry.openStatus)).toEqual(['#tSP-4 #shadowVoid']);
	});

	it('without a dePrio the window runs to the end of its trading day (16:59) and says so', () => {
		const windows = tspWindowsOf([point('peth', '2026-09-08 10:00', '#tSP-1', 1)]);
		expect(windows[0]).toMatchObject({
			close: '2026-09-08 16:59',
			closedBy: 'day-end',
			closeStatus: null,
			closeId: null,
		});
	});

	it('a window never crosses 17:00: a dePrio of the next trading day does not close it', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 16:59', '#tSP-1', 1),
			point('peth', '2026-09-08 17:00', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({ day: '2026-09-08', closedBy: 'day-end' });
		expect(windows[0]?.close).toBe('2026-09-08 16:59');
	});

	it('a holder from 17:00 on belongs to the next trading day', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 17:00', '#tSP-1', 1),
			point('peth', '2026-09-08 23:30', '#dePrio'),
		]);
		expect(windows[0]).toMatchObject({ day: '2026-09-09', open: '2026-09-08 17:00' });
		expect(windows[0]?.closedBy).toBe('dePrio');
	});

	it('finds several windows of one chart on one trading day', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			point('peth', '2026-09-08 02:00', '#dePrio'),
			point('peth', '2026-09-08 05:00', '#tSP-2', 2),
			point('peth', '2026-09-08 06:00', '#dePrio #iSP'),
		]);
		expect(windows.map((entry) => [entry.open, entry.close])).toEqual([
			['2026-09-08 01:00', '2026-09-08 02:00'],
			['2026-09-08 05:00', '2026-09-08 06:00'],
		]);
		expect(new Set(windows.map((entry) => entry.key)).size).toBe(2);
	});

	it('keeps the charts apart: a dePrio of another chart does not close the window', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			point('pbtc', '2026-09-08 02:00', '#dePrio'),
			point('pbtc', '2026-09-08 03:00', '#tSP-2', 2),
			point('peth', '2026-09-08 04:00', '#dePrio'),
		]);
		const byChart = Object.fromEntries(windows.map((entry) => [entry.chart, entry]));
		expect(byChart.peth).toMatchObject({ close: '2026-09-08 04:00', closedBy: 'dePrio' });
		expect(byChart.pbtc).toMatchObject({ open: '2026-09-08 03:00', closedBy: 'day-end' });
	});

	it('a second holder record inside an open window extends the same window', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			point('peth', '2026-09-08 01:30', '#tSP-2', 2),
			point('peth', '2026-09-08 02:00', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]?.open).toBe('2026-09-08 01:00');
	});

	it('an eGVA record inside an open window neither opens nor closes anything', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			point('peth', '2026-09-08 01:30', 'eGVA #tSP-2', 2),
			point('peth', '2026-09-08 02:00', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]?.close).toBe('2026-09-08 02:00');
	});

	it('a dePrio without an open window (holder of an earlier day or eGVA) is ignored', () => {
		expect(tspWindowsOf([point('peth', '2026-09-08 02:00', '#dePrio')])).toEqual([]);
	});

	it('orders records by clock then id, whatever the input order is', () => {
		const a = point('peth', '2026-09-08 02:00', '#dePrio');
		const b = point('peth', '2026-09-08 01:00', '#tSP-1', 1);
		const windows = tspWindowsOf([a, b]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({ openId: b.id, closeId: a.id });
	});

	it('skips a record whose clock does not parse (it opens and closes nothing)', () => {
		const windows = tspWindowsOf([
			{
				id: 900,
				chart: 'peth',
				timestamp: 'garbage',
				status: '#tSP-1',
				pips: 1,
				aqNum: null,
				storyAction: 'x',
			},
		]);
		expect(windows).toEqual([]);
	});

	it('same-minute opener and dePrio: the holder opens first when its id is lower', () => {
		const open = point('peth', '2026-09-08 02:00', '#tSP-1', 1);
		const close = point('peth', '2026-09-08 02:00', '#dePrio');
		const windows = tspWindowsOf([close, open]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({ open: '2026-09-08 02:00', close: '2026-09-08 02:00' });
	});

	it('is identical on an EDT day (-04:00) and an EST day (-05:00): the clock is used as stored', () => {
		const run = (day: string) =>
			tspWindowsOf([
				point('peth', `${day} 01:00`, '#tSP-1', 1),
				point('peth', `${day} 02:00`, '#dePrio'),
			]).map((entry) => [entry.open.slice(11), entry.close.slice(11), entry.closedBy]);
		// 2026-03-08 is the DST start in New York; 2026-11-01 is its end. 2026-09-08 is EDT, 2026-11-24 EST.
		expect(run('2026-09-08')).toEqual(run('2026-11-24'));
		expect(run('2026-03-09')).toEqual(run('2026-11-02'));
	});
});
