import { describe, expect, it } from 'vitest';
import { CHART_IDS } from '@/config/charts';
import { cryptoTestWireSchema } from '@/schemas/crypto-test';
import { cryptoTestKeyOf, cryptoTestRowCount, toCryptoTest } from '@/services/crypto-test/mappers';

const ROW = {
	time: '2025-06-07 22:47:00',
	crossnum: '3xn2ndC',
	mr: 'MCEND',
	mc_id: '45c7a030',
	entrytype: null,
	exittype: null,
	aqnum: -4.8,
	aqgtatype: 'GTA MR1-SVA4',
	action: 'void_F01',
	route: '2ndC:- route:right',
	tppdlnum: '5',
	tppdltime: '2025-06-07 22:17:00',
};

describe('crypto-test mappers', () => {
	it('derives the payload key from the history pair', () => {
		expect(cryptoTestKeyOf('peth')).toBe('poly_ethusd');
		expect(cryptoTestKeyOf('fxbtc')).toBe('fx_btcusd');
		expect(cryptoTestKeyOf('aeth')).toBe('amarkets_ethusd');
	});

	it('maps every chart in the fixed order and keeps unknown keys', () => {
		const body = cryptoTestWireSchema.parse({
			data: { poly_btcusd: [ROW], amarkets_ethusd: [ROW, ROW], metaq_eurusd: [ROW] },
			timezone: 'newyork',
			timestamp: '2026-11-26T15:13:37',
			count: 4,
		});
		const test = toCryptoTest(body, 'newyork');
		expect(Object.keys(test.byChart)).toEqual([...CHART_IDS]);
		expect(test.byChart.pbtc).toHaveLength(1);
		expect(test.byChart.aeth).toHaveLength(2);
		expect(test.byChart.peth).toEqual([]);
		// 22:47 New York in June is EDT: 02:47Z on 8 Jun, PostZone of trading day 2025-06-08 (7-8 Jun).
		expect(test.byChart.pbtc[0]).toMatchObject({
			zone: 'PostZone',
			tradingDay: '2025-06-08',
			signal: 'eggva',
			aqNum: -4.8,
		});
		expect(test.unmapped.map((entry) => entry.key)).toEqual(['metaq_eurusd']);
		expect(cryptoTestRowCount(test)).toBe(4);
	});

	it('reads the same wire text in the variant zone: 22:47 mexico (UTC-6) is 04:47Z', () => {
		const body = cryptoTestWireSchema.parse({
			data: { poly_btcusd: [ROW] },
			timezone: 'mexico',
			count: 1,
		});
		expect(toCryptoTest(body, 'mexico').byChart.pbtc[0]).toMatchObject({
			zone: 'PostZone',
			tradingDay: '2025-06-08',
		});
	});

	it('maps an empty timezone variant to zero rows (the "no data for tz" state)', () => {
		const test = toCryptoTest(
			cryptoTestWireSchema.parse({
				data: { poly_ethusd: [], fx_ethusd: [] },
				timezone: 'rio',
				count: 0,
			}),
			'rio',
		);
		expect(cryptoTestRowCount(test)).toBe(0);
		expect(test.fetchedAt).toBeNull();
	});
});
