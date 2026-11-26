import { describe, expect, it } from 'vitest';
import {
	CHART_IDS,
	CHARTS,
	chartByHistoryPair,
	chartById,
	chartBySstPair,
	chartOrderOfSstPair,
	isChartId,
} from '@/config/charts';

describe('charts', () => {
	it('keeps the fixed gsheet order', () => {
		expect(CHART_IDS).toEqual(['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc']);
	});

	it('matches the FastAPI sst PAIR_ORDER exactly', () => {
		expect(CHARTS.map((chart) => chart.sstPair)).toEqual([
			'poly-ethusd',
			'poly-btcusd',
			'fx-ethusd',
			'fx-btcusd',
			'amarket-ethusd',
			'amarket-btcusd',
		]);
	});

	it('uses the history naming scheme (amarkets with an s)', () => {
		expect(CHARTS.map((chart) => chart.historyPair)).toEqual([
			'poly-ethusd',
			'poly-btcusd',
			'fx-ethusd',
			'fx-btcusd',
			'amarkets-ethusd',
			'amarkets-btcusd',
		]);
	});

	it('uses the chart id as the pipeline key', () => {
		expect(CHARTS.every((chart) => chart.pipelineKey === chart.id)).toBe(true);
	});

	it('resolves lookups both ways', () => {
		expect(chartBySstPair('amarket-ethusd')?.id).toBe('aeth');
		expect(chartBySstPair('AMARKET-BTCUSD')?.id).toBe('abtc');
		expect(chartByHistoryPair('amarkets-btcusd')?.id).toBe('abtc');
		expect(chartBySstPair('amarkets-ethusd')).toBeUndefined();
		expect(chartById('fxeth').sstPair).toBe('fx-ethusd');
	});

	it('orders unknown pairs last instead of dropping them', () => {
		expect(chartOrderOfSstPair('poly-ethusd')).toBe(0);
		expect(chartOrderOfSstPair('amarket-btcusd')).toBe(5);
		expect(chartOrderOfSstPair('metaq-eurusd')).toBe(6);
	});

	it('validates ids', () => {
		expect(isChartId('peth')).toBe(true);
		expect(isChartId('eth')).toBe(false);
		expect(() => chartById('nope' as never)).toThrow();
	});
});
