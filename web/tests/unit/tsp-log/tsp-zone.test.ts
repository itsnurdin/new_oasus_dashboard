import { describe, expect, it } from 'vitest';
import { csvFileName, toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import {
	joinMt5Orders,
	MT5_NOT_TRADED_PREFIX,
	mt5NotTradedText,
	mt5StatusTitle,
	mt5Text,
	readySource,
} from '@/app/(dashboard)/tsp-log/_lib/mt5-orders';
import { buildTspLogData, flatLogItems } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import { type SstPoint, windowsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import {
	pipelineColumnsOf,
	TSP_LOG_MT5_STATUS_KEY,
	TSP_LOG_MT5_SYMBOL_KEY,
} from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { TradeOrder } from '@/types/trade';

let nextId = 1;
function point(
	chart: ChartId,
	clock: string,
	status: string | null,
	storyAction: string | null = 'x',
	pips: number | null = null,
): SstPoint {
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

describe('TSP windows of a Zone 2 trading day (23:00 D-1 -> 17:00 D)', () => {
	it('opens at a 23:30 holder of D-1, closes at the dePrio of the next morning, one trading day D', () => {
		const { windows } = windowsOf([
			point('peth', '2026-09-07 23:30', '#tSP-1'),
			point('peth', '2026-09-08 07:05', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			kind: 'tSP',
			chart: 'peth',
			day: '2026-09-08',
			open: '2026-09-07 23:30',
			close: '2026-09-08 07:05',
			closedBy: 'dePrio',
		});
	});

	it('closes an open window at 16:59 of the trading day D, never at midnight and never at 22:59', () => {
		const { windows } = windowsOf([point('peth', '2026-09-07 23:10', '#tSP-1')]);
		expect(windows[0]).toMatchObject({
			day: '2026-09-08',
			open: '2026-09-07 23:10',
			close: '2026-09-08 16:59',
			closedBy: 'day-end',
		});
	});

	it('keeps the Pre (23:00-06:59) and the Post (07:00-16:59) records of one day in one window', () => {
		const { windows } = windowsOf([
			point('fxeth', '2026-09-07 23:00', '#tSP-1'),
			point('fxeth', '2026-09-08 06:59', '#tSP-1'),
			point('fxeth', '2026-09-08 07:00', '#tSP-1'),
			point('fxeth', '2026-09-08 16:40', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			open: '2026-09-07 23:00',
			close: '2026-09-08 16:40',
			closedBy: 'dePrio',
		});
	});

	it('opens an iSP window at 23:45 and ends it at the iSP dePrio of D', () => {
		const { windows } = windowsOf([
			point('aeth', '2026-09-07 23:45', '#iSP'),
			point('aeth', '2026-09-08 08:00', '#dePrio #iSP'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0]).toMatchObject({
			kind: 'iSP',
			day: '2026-09-08',
			open: '2026-09-07 23:45',
			close: '2026-09-08 08:00',
		});
	});

	it('starts a new trading day at 23:00 of D, not at 17:00: 22:59 of D belongs to D+1', () => {
		const { windows } = windowsOf([
			point('peth', '2026-09-08 23:05', '#tSP-1'),
			point('peth', '2026-09-09 07:30', '#dePrio'),
		]);
		expect(windows).toHaveLength(1);
		expect(windows[0].day).toBe('2026-09-09');
	});
});

describe('MT5 source of a zone that is not traded', () => {
	const zone2 = { state: 'not-traded', zone: 'Zone 2' } as const;
	const rows = [
		{
			id: 'a',
			chart: 'aeth' as ChartId,
			orderLink: {
				chart: 'aeth' as ChartId,
				minute: '2026-09-07 23:30',
				key: 'FrA1-nMR',
				phase: 'open' as const,
			},
		},
		{ id: 'b', chart: 'peth' as ChartId },
	];

	it('names the text "Not traded in <zone>" with the zone verbatim', () => {
		expect(mt5NotTradedText('Zone 2')).toBe('Not traded in Zone 2');
		expect(mt5NotTradedText('Zone 9')).toBe('Not traded in Zone 9');
		expect(mt5NotTradedText('Zone 2').startsWith(MT5_NOT_TRADED_PREFIX)).toBe(true);
	});

	it('gives every row the not-traded cell, the linked and the unlinked one', () => {
		const join = joinMt5Orders(rows, zone2);
		for (const id of ['a', 'b', 'unknown-row']) {
			const cell = join.cellOf(id);
			expect(cell.kind).toBe('not-traded');
			expect(cell.status).toBe('Not traded in Zone 2');
			expect(cell.order).toBeNull();
			expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY)).toBe('Not traded in Zone 2');
			expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe('Not traded in Zone 2');
			expect(mt5Text(cell, TSP_LOG_MT5_SYMBOL_KEY, 'csv')).toBe('');
		}
		expect(join.unmatched).toEqual([]);
		expect(join.carry(rows).cellOf('a').kind).toBe('not-traded');
		expect(mt5StatusTitle(join.cellOf('a'))).toContain('Zone 2');
	});

	it('never joins a Zone 1 order to a Zone 2 page on the same 23:30 minute (Zone 1 and Zone 2 PreZone overlap)', () => {
		const zoneOneOrder = {
			chart: 'aeth',
			tradingDay: '2026-09-08',
			minuteEt: '2026-09-07 23:30',
			closeMinuteEt: '2026-09-08 00:10',
			positionKey: 'FrA1-nMR',
			state: 'closed',
			mode: 'demo',
			closeAttempts: 1,
			zone: 'Zone 1',
		} as unknown as TradeOrder;
		const ready = joinMt5Orders(rows, readySource([zoneOneOrder], false));
		expect(ready.cellOf('a').kind).toBe('filled');
		const zoneTwoPage = joinMt5Orders(rows, readySource([zoneOneOrder], false, 'Zone 2'));
		expect(zoneTwoPage.cellOf('a').kind).toBe('none');
		expect(zoneTwoPage.cellOf('a').order).toBeNull();
		const notTraded = joinMt5Orders(rows, zone2);
		expect(notTraded.cellOf('a').kind).toBe('not-traded');
		expect(notTraded.cellOf('a').order).toBeNull();
	});
});

describe('TSP Log data and CSV of a non-default zone', () => {
	const NONE = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] };
	const sst = [
		point('aeth', '2026-09-07 23:30', '#tSP-1', 'story'),
		point('aeth', '2026-09-08 07:10', null, 'FrA1-nMR AO'),
		point('aeth', '2026-09-08 07:30', '#dePrio', 'story'),
	];
	const byChart = {
		...NONE,
		aeth: [
			{
				id: 'aeth#0',
				cells: {
					time: '2026-09-08 07:10:00',
					MC_id: 'm1',
					EntryType: 'BA(o)',
					AQGTAtype: 'FrA1-nMR AO',
				},
			},
		],
	};
	const range = { from: '2026-09-08', to: '2026-09-08' };
	const build = (zone?: string) =>
		buildTspLogData(
			byChart,
			createPrezoneIndex([]),
			range,
			sst,
			zone === undefined ? undefined : { zone },
		);

	it('Zone 1 and an absent zone give the same data, refs untouched', () => {
		const absent = build();
		expect(build('Zone 1')).toEqual(absent);
		for (const row of absent.rows) expect(row.ref).not.toContain('Zone');
	});

	const once = (ref: string, zone: string) => ref.split(` · ${zone}`).length - 1 === 1;

	it('Zone 2 rows carry " · Zone 2" exactly once in the ref, the sst rows and the pipeline rows alike', () => {
		const zone2 = build('Zone 2');
		const absent = build();
		expect(zone2.rows.length).toBe(absent.rows.length);
		expect(zone2.rows.some((row) => row.origin === 'sst')).toBe(true);
		expect(zone2.rows.some((row) => row.origin === 'pipeline')).toBe(true);
		for (const row of zone2.rows) expect(once(row.ref, 'Zone 2')).toBe(true);
		for (const row of zone2.rows.filter((entry) => entry.origin === 'sst'))
			expect(row.ref).toContain('2026-09-0');
	});

	it('an unknown zone is carried verbatim, never rewritten to Zone 1', () => {
		for (const row of build('Zone 9').rows) {
			expect(once(row.ref, 'Zone 9')).toBe(true);
			expect(row.ref).not.toContain('Zone 1');
		}
	});

	it('the CSV Tag of a 03:00 row is Prezone in Zone 2 and Postzone in Zone 1', () => {
		const items = [
			{
				type: 'row' as const,
				key: 'k',
				row: {
					...build().rows[0],
					time: '2026-09-08 03:00:00',
					kind: '' as const,
					grey: false,
				},
			},
		];
		const columns = [{ key: 'time', label: 'Time', width: 80 }];
		const tag = (zone?: string) =>
			toTspLogCsv(columns as never, items, undefined, zone)
				.split('\r\n')[1]
				.split(',')[0];
		expect(tag()).toBe('Postzone');
		expect(tag('Zone 1')).toBe('Postzone');
		expect(tag('Zone 2')).toBe('Prezone');
	});

	// D70: the MT5 status column is gone, so the state text is not in the CSV any more; the model keeps it on every row
	// and every MT5 CSV cell of a not-traded zone is empty.
	it('a not-traded zone is state "Not traded in Zone 2" on every row in the model and writes empty MT5 CSV cells', () => {
		const data = build('Zone 2');
		const mt5 = joinMt5Orders(data.rows, { state: 'not-traded', zone: 'Zone 2' });
		expect(data.rows.length).toBeGreaterThan(0);
		for (const row of data.rows) {
			const cell = mt5.cellOf(row.id);
			expect(cell.kind).toBe('not-traded');
			expect(mt5Text(cell, TSP_LOG_MT5_STATUS_KEY, 'csv')).toBe('Not traded in Zone 2');
		}
		const csv = toTspLogCsv(
			pipelineColumnsOf(['time'], { variant: 'tsp-log', mt5: true }),
			flatLogItems(data.rows, 'asc'),
			mt5,
			'Zone 2',
		);
		const [header = '', ...body] = csv.trim().split('\r\n');
		const names = header.split(',');
		const symbol = names.indexOf('Symbol');
		const comment = names.indexOf('Comment');
		expect(symbol).toBeGreaterThan(-1);
		const orderRows = body.filter((entry) => !entry.includes('Total pips'));
		expect(orderRows.length).toBeGreaterThan(0);
		for (const line of orderRows) {
			expect(line.split(',')[symbol]).toBe('');
			expect(line.split(',')[comment]).toBe('');
		}
		expect(csv).not.toContain('Not traded');
	});

	it('the file name carries the zone only when it is not the default', () => {
		expect(csvFileName('all', '2026-09-08', '2026-09-08')).toBe(
			'pipeline_all_2026-09-08_2026-09-08.csv',
		);
		expect(csvFileName('all', '2026-09-08', '2026-09-08', 'Zone 1')).toBe(
			'pipeline_all_2026-09-08_2026-09-08.csv',
		);
		expect(csvFileName('all', '2026-09-08', '2026-09-08', 'Zone 2')).toBe(
			'pipeline_all_Zone-2_2026-09-08_2026-09-08.csv',
		);
	});
});
