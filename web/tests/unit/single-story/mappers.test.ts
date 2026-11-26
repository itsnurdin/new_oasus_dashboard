import { describe, expect, it } from 'vitest';
import {
	cellNumber,
	cellText,
	filterMarketRows,
	parseWireTime,
	signalOf,
	toMarketRow,
	toPairHistory,
} from '@/services/pairs/mappers';

/** Live shape of `/pairs/amarkets-btcusd/history?limit=2` (lower-cased keys, nullable text). */
const WIRE_ROW = {
	time: '2026-11-26 09:55:00',
	crossnum: '2xn1stC',
	mr: 'MCEND',
	mc_id: '300ce0b6',
	entrytype: null,
	exittype: 'SA(c)-MCEND',
	aqnum: 1.0,
	aqgtatype: 'GTA MR1-SVA4',
	action: 'Void_F01',
	route: '2ndC:- route:left',
	tppdlnum: 'C5',
	tppdltime: '2026-11-26 09:32:00',
};

describe('pairs mappers', () => {
	it('reads cells verbatim and empty as null', () => {
		expect(cellText('#tSP-1')).toBe('#tSP-1');
		expect(cellText('')).toBeNull();
		expect(cellText(null)).toBeNull();
		expect(cellText(2.97)).toBe('2.97');
		expect(cellNumber('-4.8')).toBe(-4.8);
		expect(cellNumber('n/a')).toBeNull();
		expect(cellNumber('')).toBeNull();
	});

	it('parses naive wire times as UTC and honours an offset', () => {
		expect(parseWireTime('2026-09-08 01:00:00')?.toISOString()).toBe(
			'2026-09-08T01:00:00.000Z',
		);
		expect(parseWireTime('2026-09-08T01:00:00+02:00')?.toISOString()).toBe(
			'2026-09-07T23:00:00.000Z',
		);
		expect(parseWireTime('not a time')).toBeNull();
		expect(parseWireTime(null)).toBeNull();
	});

	it('maps one row with trading day, UTC zone and signal', () => {
		const row = toMarketRow(WIRE_ROW, 0);
		expect(row).toMatchObject({
			id: '2026-11-26 09:55:00#0',
			date: '2026-11-26',
			clock: '09:55:00',
			tradingDay: '2026-11-26',
			zone: 'PostZone',
			mr: 'MCEND',
			mcId: '300ce0b6',
			entryType: null,
			exitType: 'SA(c)-MCEND',
			aqNum: 1,
			aqText: '1',
			signal: 'winner',
		});
	});

	it('uses the UTC zone rule (not the old New York 13-17 rule) on the boundaries', () => {
		const at = (time: string) => toMarketRow({ ...WIRE_ROW, time }, 0);
		expect(at('2026-09-07 16:59:59')).toMatchObject({
			zone: 'PostZone',
			tradingDay: '2026-09-07',
		});
		expect(at('2026-09-07 17:00:00')).toMatchObject({
			zone: 'PreZone',
			tradingDay: '2026-09-08',
		});
		expect(at('2026-09-08 00:59:00').zone).toBe('PreZone');
		expect(at('2026-09-08 01:00:00').zone).toBe('PostZone');
		expect(at('2026-09-08 14:00:00').zone).toBe('PostZone');
	});

	it('keeps a row whose time cannot be read', () => {
		const row = toMarketRow({ ...WIRE_ROW, time: null }, 3);
		expect(row).toMatchObject({ id: 'no-time#3', tradingDay: null, zone: null });
	});

	it('classifies the AQ sign: winner, eggva, ghost', () => {
		expect(signalOf(2.97)).toBe('winner');
		expect(signalOf(-4.8)).toBe('eggva');
		expect(signalOf(0)).toBe('ghost');
		expect(signalOf(null)).toBe('ghost');
	});

	it('maps the envelope and keeps the served order', () => {
		const history = toPairHistory('abtc', {
			pair: 'amarkets-btcusd',
			data: [WIRE_ROW, { ...WIRE_ROW, time: '2026-11-26 09:54:00' }],
			timestamp: '2026-11-26T15:13:37.291817',
			count: 2,
		});
		expect(history.chart).toBe('abtc');
		expect(history.rows.map((row) => row.time)).toEqual([
			'2026-11-26 09:55:00',
			'2026-11-26 09:54:00',
		]);
		expect(history.fetchedAt).toBe('2026-11-26T15:13:37.291817');
	});

	it('filters by search and inclusive trading-day range without mutating', () => {
		const rows = [
			toMarketRow({ ...WIRE_ROW, time: '2026-09-07 16:00:00', action: 'MagBuy' }, 0),
			toMarketRow({ ...WIRE_ROW, time: '2026-09-07 18:00:00', action: 'to F03' }, 1),
			toMarketRow({ ...WIRE_ROW, time: '2026-09-09 02:00:00', action: 'magbuy x' }, 2),
		];
		const snapshot = [...rows];
		expect(filterMarketRows(rows, { q: 'MAGBUY', from: null, to: null })).toHaveLength(2);
		expect(
			filterMarketRows(rows, { q: '', from: '2026-09-08', to: '2026-09-08' }).map(
				(r) => r.id,
			),
		).toEqual(['2026-09-07 18:00:00#1']);
		expect(filterMarketRows(rows, { q: '', from: '2026-09-09', to: null })).toHaveLength(1);
		expect(rows).toEqual(snapshot);
	});
});
