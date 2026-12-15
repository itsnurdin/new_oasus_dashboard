import { describe, expect, it } from 'vitest';
import {
	isDePrio,
	isIspDePrio,
	isIspHolder,
	isNonEgvaTspHolder,
	isShadowVoid,
	type SstPoint,
	tspWindowsOf,
	windowsOf,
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

describe('iSP windows (D-id AMB-175 sibling: TSP Log iSP kind)', () => {
	it.each([
		['#iSP', true],
		['#dePrio #iSP', true],
		['#iSP #dePrio', true],
		['#tSP-2', false],
		['None', false],
		['dePrio #2 iSP-cC', false],
		['', false],
		[null, false],
	])('iSP token of %j is %s', (status, expected) => {
		expect(isIspHolder(status)).toBe(expected);
	});

	it('every tSP window carries kind tSP and keeps its key (no suffix)', () => {
		const windows = tspWindowsOf([
			point('peth', '2026-09-08 01:41', '#tSP-2', 8.4),
			point('peth', '2026-09-08 02:08', '#dePrio'),
		]);
		expect(windows[0]).toMatchObject({ kind: 'tSP', key: 'peth|2026-09-08|2026-09-08 01:41' });
	});

	it('opens at the first #iSP record and closes, inclusive, at the first later #dePrio #iSP', () => {
		const { windows, anomalies } = windowsOf([
			point('fxeth', '2026-11-24 05:06', 'None', 7.7),
			point('fxeth', '2026-11-24 05:06', '#iSP'),
			point('fxeth', '2026-11-24 05:21', 'None'),
			point('fxeth', '2026-11-24 05:23', '#dePrio #iSP', -1.7),
		]);
		expect(anomalies).toEqual([]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			kind: 'iSP',
			chart: 'fxeth',
			day: '2026-11-24',
			open: '2026-11-24 05:06',
			close: '2026-11-24 05:23',
			closedBy: 'dePrio',
			openStatus: '#iSP',
			closeStatus: '#dePrio #iSP',
			key: 'fxeth|2026-11-24|2026-11-24 05:06|iSP',
		});
	});

	it.each([
		['#dePrio #iSP', true],
		['#iSP #dePrio', true],
		['dePrio #2 iSP-cC', true],
		['#dePrio', false],
		['dePrio', false],
		['#isoeGVA #dePrio', false],
		['#iSP', false],
		['iSP-cC', false],
		['#tSP-2', false],
		[null, false],
	])('E6: iSP dePrio of %j is %s', (status, expected) => {
		expect(isIspDePrio(status)).toBe(expected);
	});

	it.each([
		['#shadowVoid', true],
		['#tSP-1 #shadowVoid', true],
		['shadowVoid', false],
		['#tSP-1', false],
		[null, false],
	])('shadowVoid of %j is %s', (status, expected) => {
		expect(isShadowVoid(status)).toBe(expected);
	});

	it('E6: closes at the iSP dePrio (`#dePrio #iSP`, legacy `dePrio #n iSP-cC`) and runs to 16:59 without one', () => {
		for (const closer of ['#dePrio #iSP', 'dePrio #2 iSP-cC']) {
			const closed = windowsOf([
				point('peth', '2026-09-08 01:00', '#iSP'),
				point('peth', '2026-09-08 02:00', closer),
			]).windows;
			expect(closed[0]).toMatchObject({
				kind: 'iSP',
				close: '2026-09-08 02:00',
				closedBy: 'dePrio',
			});
		}
		const open = windowsOf([point('peth', '2026-09-08 10:00', '#iSP')]).windows;
		expect(open[0]).toMatchObject({
			kind: 'iSP',
			close: '2026-09-08 16:59',
			closedBy: 'day-end',
			closeId: null,
		});
	});

	it('E6: a plain #dePrio and `#isoeGVA #dePrio` do NOT close an iSP window', () => {
		for (const plainClosers of [
			['#dePrio'],
			['#isoeGVA #dePrio'],
			['#dePrio', '#isoeGVA #dePrio'],
		]) {
			const { windows, anomalies } = windowsOf([
				point('pbtc', '2026-12-15 05:21', '#iSP'),
				...plainClosers.map((status, index) =>
					point('pbtc', `2026-12-15 05:${30 + index}`, status),
				),
			]);
			expect(anomalies).toEqual([]);
			expect(windows).toHaveLength(1);
			expect(windows[0]).toMatchObject({
				kind: 'iSP',
				close: '2026-12-15 16:59',
				closedBy: 'day-end',
				closeId: null,
			});
		}
	});

	it('E6: a plain #dePrio inside an open iSP window (no tSP window open) is ignored; the iSP window stays one', () => {
		const { windows } = windowsOf([
			point('peth', '2026-09-08 01:00', '#iSP'),
			point('peth', '2026-09-08 01:30', '#dePrio'),
			point('peth', '2026-09-08 02:00', '#iSP'),
			point('peth', '2026-09-08 03:00', '#dePrio #iSP'),
		]);
		// one iSP window from the first #iSP to the first iSP dePrio; the plain dePrio at 01:30 closed nothing.
		expect(
			windows.map((entry) => [entry.kind, entry.open.slice(11), entry.close.slice(11)]),
		).toEqual([['iSP', '01:00', '03:00']]);
	});

	it('a second #iSP record inside an open iSP window extends it, no anomaly', () => {
		const { windows, anomalies } = windowsOf([
			point('peth', '2026-09-08 01:00', '#iSP'),
			point('peth', '2026-09-08 01:00', '#iSP'),
			point('peth', '2026-09-08 02:00', '#dePrio #iSP'),
		]);
		expect(windows).toHaveLength(1);
		expect(anomalies).toEqual([]);
	});

	it('a #dePrio #iSP closer alone opens nothing', () => {
		expect(windowsOf([point('peth', '2026-09-08 02:00', '#dePrio #iSP')]).windows).toEqual([]);
	});

	it('an #iSP record inside an open tSP window opens no second window and is flagged', () => {
		const iSpRecord = point('peth', '2026-09-08 01:30', '#iSP');
		const { windows, anomalies } = windowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			iSpRecord,
			point('peth', '2026-09-08 02:00', '#dePrio'),
		]);
		expect(windows.map((entry) => entry.kind)).toEqual(['tSP']);
		expect(anomalies).toEqual([
			{
				kind: 'iSP-in-tSP',
				chart: 'peth',
				day: '2026-09-08',
				minute: '2026-09-08 01:30',
				id: iSpRecord.id,
			},
		]);
	});

	it('a tSP holder inside an open iSP window keeps its own tSP window; the iSP window ends the minute before (flagged)', () => {
		const holder = point('peth', '2026-09-08 01:30', '#tSP-1', 1);
		const { windows, anomalies } = windowsOf([
			point('peth', '2026-09-08 01:00', '#iSP'),
			holder,
			point('peth', '2026-09-08 02:00', '#dePrio'),
		]);
		expect(
			windows.map((entry) => [
				entry.kind,
				entry.open.slice(11),
				entry.close.slice(11),
				entry.closedBy,
			]),
		).toEqual([
			['iSP', '01:00', '01:29', 'tSP'],
			['tSP', '01:30', '02:00', 'dePrio'],
		]);
		expect(anomalies.map((entry) => [entry.kind, entry.id])).toEqual([
			['tSP-in-iSP', holder.id],
		]);
	});

	it('an iSP window and a tSP window of different charts or consecutive windows of one chart coexist', () => {
		const { windows, anomalies } = windowsOf([
			point('peth', '2026-09-08 01:00', '#tSP-1', 1),
			point('pbtc', '2026-09-08 01:10', '#iSP'),
			point('peth', '2026-09-08 02:00', '#dePrio'),
			point('peth', '2026-09-08 03:00', '#iSP'),
			point('peth', '2026-09-08 04:00', '#dePrio #iSP'),
			point('pbtc', '2026-09-08 05:00', '#dePrio #iSP'),
		]);
		expect(anomalies).toEqual([]);
		expect(
			windows.map((entry) => [
				entry.chart,
				entry.kind,
				entry.open.slice(11),
				entry.close.slice(11),
			]),
		).toEqual([
			['peth', 'tSP', '01:00', '02:00'],
			['pbtc', 'iSP', '01:10', '05:00'],
			['peth', 'iSP', '03:00', '04:00'],
		]);
		expect(new Set(windows.map((entry) => entry.key)).size).toBe(3);
	});

	it('an eGVA holder does not count as a tSP holder inside an iSP window', () => {
		const { windows, anomalies } = windowsOf([
			point('peth', '2026-09-08 01:00', '#iSP'),
			point('peth', '2026-09-08 01:30', 'eGVA #tSP-2', 2),
			point('peth', '2026-09-08 02:00', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(anomalies).toEqual([]);
	});

	it('an iSP window never crosses 17:00', () => {
		const { windows } = windowsOf([
			point('peth', '2026-09-08 16:59', '#iSP'),
			point('peth', '2026-09-08 17:00', '#dePrio #iSP'),
		]);
		expect(windows[0]).toMatchObject({ day: '2026-09-08', closedBy: 'day-end' });
	});
});
