import { describe, expect, it } from 'vitest';
import { barOf, originOfBar } from '@/app/(dashboard)/chart/_lib/bar-navigation';
import { barHeading, markersByBar } from '@/app/(dashboard)/chart/_lib/bar-tooltip';
import { originOf, pipeMarkersOf, sstMarkersOf } from '@/app/(dashboard)/chart/_lib/chart-markers';
import { cycleMarkersOf } from '@/app/(dashboard)/chart/_lib/cycle-events';
import { markerSlots, originSlots } from '@/app/(dashboard)/chart/_lib/price-series';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { clockMs, toChartTime } from '@/lib/chart-view/time-axis';

/**
 * The Chart follows the global zone (D-f): the bar of a record is the bucket of the zone day start (Zone 1 17:00,
 * Zone 2 23:00, Zone 3 05:00). Zone 1 (no zone argument) stays exactly as before.
 */
const at = (clock: string): number => toChartTime(clock) as number;
const ms = (clock: string): number => clockMs(clock) as number;

const marker = (clock: string, extra: Partial<ChartMarker> = {}): ChartMarker => ({
	id: `m#${clock}`,
	kind: 'sst',
	ms: clockMs(clock),
	chart: 'peth',
	tradingDay: '',
	ref: '',
	text: '',
	grey: false,
	...extra,
});

describe('barOf by zone', () => {
	it('Zone 2 4h bars open at 23:00, 03:00, 07:00 (origin 23:00)', () => {
		expect(barOf(ms('2026-09-15 23:00:00'), 240, 'Zone 2')).toBe(at('2026-09-15 23:00:00'));
		expect(barOf(ms('2026-09-16 02:59:00'), 240, 'Zone 2')).toBe(at('2026-09-15 23:00:00'));
		expect(barOf(ms('2026-09-16 03:00:00'), 240, 'Zone 2')).toBe(at('2026-09-16 03:00:00'));
		expect(barOf(ms('2026-09-16 07:15:00'), 240, 'Zone 2')).toBe(at('2026-09-16 07:00:00'));
		expect(barOf(ms('2026-09-16 16:40:00'), 240, 'Zone 2')).toBe(at('2026-09-16 15:00:00'));
	});

	it('Zone 1 (no argument, default or empty zone) keeps the 17:00 origin', () => {
		const time = ms('2026-09-15 23:30:00');
		expect(barOf(time, 240)).toBe(at('2026-09-15 21:00:00'));
		expect(barOf(time, 240, 'Zone 1')).toBe(at('2026-09-15 21:00:00'));
		expect(barOf(time, 240, '')).toBe(at('2026-09-15 21:00:00'));
		expect(barOf(null, 240, 'Zone 2')).toBeNull();
	});

	it('a zone without a configured window buckets on the clock midnight (never Zone 1)', () => {
		expect(barOf(ms('2026-09-16 02:59:00'), 240, 'Zone 9')).toBe(at('2026-09-16 00:00:00'));
	});
});

describe('markersByBar / markerSlots by zone', () => {
	const list = [marker('2026-09-15 23:30:00'), marker('2026-09-16 04:10:00')];

	it('buckets Zone 2 markers from 23:00', () => {
		const byBar = markersByBar(list, 240, 'Zone 2');
		expect([...byBar.keys()]).toEqual([at('2026-09-15 23:00:00'), at('2026-09-16 03:00:00')]);
		expect(markerSlots(list, 240, 'Zone 2')).toEqual([
			at('2026-09-15 23:00:00'),
			at('2026-09-16 03:00:00'),
		]);
	});

	it('Zone 1 default buckets the same markers on 17:00 bars', () => {
		expect([...markersByBar(list, 240).keys()]).toEqual([
			at('2026-09-15 21:00:00'),
			at('2026-09-16 01:00:00'),
		]);
		expect(markerSlots(list, 240)).toEqual([
			at('2026-09-15 21:00:00'),
			at('2026-09-16 01:00:00'),
		]);
	});

	it('keeps a record of 17:00-22:59 (Zone 2 extra time since D-56) on its own bar, never dropped', () => {
		const dead = marker('2026-09-15 20:30:00');
		const byBar = markersByBar([dead], 240, 'Zone 2');
		expect([...byBar.values()].flat()).toEqual([dead]);
		expect([...byBar.keys()]).toEqual([at('2026-09-15 19:00:00')]);
	});
});

describe('origins by zone', () => {
	const origin = originOf({ TpPdLtime: '2026-09-15 23:12:00', TpPdLnum: '3' });
	const record = marker('2026-09-16 04:10:00', { kind: 'cycle', origin });

	it('originSlots buckets the origin on the Zone 2 grid', () => {
		const span = [at('2026-09-15 23:00:00'), at('2026-09-16 03:00:00')];
		expect(originSlots([record], 240, span, 'Zone 2')).toEqual([at('2026-09-15 23:00:00')]);
		expect(originSlots([record], 240, span)).toEqual([]);
	});

	it('originOfBar finds the origin bar on the zone grid', () => {
		const found = originOfBar([record], at('2026-09-16 03:00:00'), 240, 'Zone 2');
		expect(found?.bar).toBe(at('2026-09-15 23:00:00'));
		const zone1 = originOfBar([record], at('2026-09-16 01:00:00'), 240);
		expect(zone1?.bar).toBe(at('2026-09-15 21:00:00'));
	});
});

describe('marker context names the zone only when it is not Zone 1', () => {
	const records = [
		{ id: 1, timestamp: '2026-09-15T23:30:00+00:00', story_action: 'FSP', status: null },
	];

	it('Zone 1 refs are byte-identical', () => {
		const zone1 = sstMarkersOf('peth', records);
		expect(zone1[0].ref).toBe('peth · 15-16 Sep · 2026-09-15 23:30 ET');
		expect(sstMarkersOf('peth', records, 'Zone 1')[0].ref).toBe(zone1[0].ref);
		expect(sstMarkersOf('peth', records, '')[0].ref).toBe(zone1[0].ref);
	});

	it('a Zone 2 sst ref ends with the zone', () => {
		expect(sstMarkersOf('peth', records, 'Zone 2')[0].ref).toBe(
			'peth · 15-16 Sep · 2026-09-15 23:30 ET · Zone 2',
		);
	});

	it('a Zone 2 cycle ref ends with the zone', () => {
		const rows = [
			{ id: 'peth#1', cells: { time: '2026-09-15 23:40:00', MR: 'MCEND', MC_id: 'a' } },
		];
		const [event] = cycleMarkersOf(
			'peth',
			rows,
			{ from: '2026-09-16', to: '2026-09-16' },
			'Zone 2',
		);
		expect(event.ref).toBe('peth · 15-16 Sep · 2026-09-15 23:40 ET · Zone 2');
		const [plain] = cycleMarkersOf('peth', rows, { from: '2026-09-16', to: '2026-09-16' });
		expect(plain.ref).toBe('peth · 15-16 Sep · 2026-09-15 23:40 ET');
	});

	it('a pipe ref gets the zone once (also when the row ref already has it)', () => {
		const row = {
			id: 'peth#1',
			chart: 'peth',
			time: '2026-09-15 23:40:00',
			clock: '2026-09-15 23:40:00',
			action: 'Buy',
			entry: '',
			exit: '',
			grey: false,
			ref: 'peth · 15-16 Sep · 2026-09-15 23:40 ET',
			source: { id: 'peth#1', cells: {} },
		} as never;
		expect(pipeMarkersOf('peth', [row])[0].ref).toBe('peth · 15-16 Sep · 2026-09-15 23:40 ET');
		expect(pipeMarkersOf('peth', [row], 'Zone 2')[0].ref).toBe(
			'peth · 15-16 Sep · 2026-09-15 23:40 ET · Zone 2',
		);
		const named = {
			...(row as object),
			ref: 'peth · 15-16 Sep · 2026-09-15 23:40 ET · Zone 2',
		} as never;
		expect(pipeMarkersOf('peth', [named], 'Zone 2')[0].ref).toBe(
			'peth · 15-16 Sep · 2026-09-15 23:40 ET · Zone 2',
		);
	});
});

describe('cycle markers in the Zone 2 extra time 17:00-22:59 (D-56: day D, it rolled to D+1 before)', () => {
	const rows = [
		{ id: 'peth#1', cells: { time: '2026-09-15 20:00:00', MR: 'MCEND', MC_id: 'a' } },
	];
	it('belongs to the trading day of its zone: 20:00 is D+1 in Zone 1 and D in Zone 2', () => {
		const range = { from: '2026-09-15', to: '2026-09-15' };
		expect(cycleMarkersOf('peth', rows, range)).toHaveLength(0);
		expect(cycleMarkersOf('peth', rows, range, 'Zone 2')).toHaveLength(1);
		const next = { from: '2026-09-16', to: '2026-09-16' };
		expect(cycleMarkersOf('peth', rows, next)).toHaveLength(1);
		expect(cycleMarkersOf('peth', rows, next, 'Zone 2')).toHaveLength(0);
		// An unconfigured zone has no trading day to compare: the event is kept.
		expect(cycleMarkersOf('peth', rows, next, 'Zone 9')).toHaveLength(1);
	});

	it('drops a TpPdL anchor of an earlier day on a row of the range, keeps an in-range one', () => {
		const row = (anchor: string) => [
			{
				id: 'peth#2',
				cells: {
					time: '2026-09-08 07:30:00',
					MC_id: 'a',
					MR: 'MR+1',
					TpPdLtime: anchor,
				},
			},
		];
		const range = { from: '2026-09-10', to: '2026-09-10' };
		const events = (anchor: string, r: typeof range) =>
			cycleMarkersOf('peth', row(anchor), r, 'Zone 2').filter((m) => m.text === 'TpPdL');
		// 2026-09-07 19:00 is the extra time of the Zone 2 day 7 Sep: outside 10 Sep.
		expect(events('2026-09-07 19:00:00', range)).toHaveLength(0);
		expect(
			events('2026-09-07 19:00:00', { from: '2026-09-07', to: '2026-09-07' }),
		).toHaveLength(1);
	});
});

describe('Zone 3 markers and bars (D-56)', () => {
	const rows = [
		{ id: 'peth#1', cells: { time: '2026-12-24 04:59:00', MR: 'MCEND', MC_id: 'a' } },
	];
	it('04:59 of D+1 is still trading day D, named by its single date', () => {
		const [event] = cycleMarkersOf(
			'peth',
			rows,
			{ from: '2026-12-23', to: '2026-12-23' },
			'Zone 3',
		);
		expect(event.tradingDay).toBe('2026-12-23');
		expect(event.ref).toBe('peth · 23 Dec · 2026-12-24 04:59 ET · Zone 3');
	});

	it('4h bars open at 05:00, 09:00, 13:00', () => {
		expect(barOf(ms('2026-12-23 05:00:00'), 240, 'Zone 3')).toBe(at('2026-12-23 05:00:00'));
		expect(barOf(ms('2026-12-23 12:59:00'), 240, 'Zone 3')).toBe(at('2026-12-23 09:00:00'));
		expect(barOf(ms('2026-12-24 04:59:00'), 240, 'Zone 3')).toBe(at('2026-12-24 01:00:00'));
	});

	it('the bar heading and the crosshair label name the day of the zone', () => {
		const bar = at('2026-12-24 01:00:00');
		expect(barHeading('peth', bar, 240, 'Zone 3')).toBe(
			'peth · 23 Dec · 2026-12-24 01:00 ET · 4h bar',
		);
		expect(barHeading('peth', bar, 240)).toBe(
			'peth · 23-24 Dec · 2026-12-24 01:00 ET · 4h bar',
		);
		expect(barHeading('peth', bar, 240, 'Zone 9')).toBe('peth · 2026-12-24 01:00 ET · 4h bar');
	});
});
