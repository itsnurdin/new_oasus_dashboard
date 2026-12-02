import { describe, expect, it } from 'vitest';
import {
	cycleMarkerText,
	markerSlots,
	originSlots,
	toCandleData,
	toVolumeData,
	withWhitespaceSlots,
} from '@/app/(dashboard)/chart/_lib/price-series';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import type { ChartColors } from '@/lib/chart-view/theme-colors';
import { clockMs, toChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle } from '@/types/pairs';

/** Chart seconds of an ET clock that is known to parse (test data). */
const at = (clock: string): number => toChartTime(clock) as number;

const colors: ChartColors = {
	surface: 'rgb(255, 255, 255)',
	ink: 'rgb(10, 10, 10)',
	muted: 'rgb(100, 100, 100)',
	line: 'rgb(230, 230, 230)',
	up: 'rgb(0, 110, 80)',
	down: 'rgb(180, 20, 20)',
	notInPrezone: 'rgb(120, 120, 120)',
	pair: {
		peth: 'rgb(0, 110, 150)',
		pbtc: 'rgb(150, 0, 100)',
		fxeth: 'rgb(60, 60, 160)',
		fxbtc: 'rgb(120, 40, 140)',
		aeth: 'rgb(60, 120, 0)',
		abtc: 'rgb(120, 100, 0)',
	},
	font: 'monospace',
};

function candle(clock: string, open: number, close: number, volume: number | null): PairCandle {
	return {
		clock,
		time: toChartTime(clock) as PairCandle['time'],
		open,
		high: Math.max(open, close) + 1,
		low: Math.min(open, close) - 1,
		close,
		volume,
		spread: null,
	};
}

function marker(kind: MarkerKind, clock: string, id: string, grey = false): ChartMarker {
	return {
		id,
		kind,
		ms: clockMs(clock),
		chart: 'peth',
		tradingDay: '2026-09-01',
		ref: `peth · 31 Aug-1 Sep · ${clock.slice(0, 16)} ET`,
		text: `text ${id}`,
		grey,
	};
}

describe('toCandleData / toVolumeData', () => {
	const candles = [
		candle('2026-09-01 12:30:00', 2420.6, 2425.77, 10),
		candle('2026-09-01 12:45:00', 2426, 2421, null),
	];

	it('keeps OHLC and the chart time of every candle', () => {
		expect(toCandleData(candles)).toEqual([
			{ time: candles[0].time, open: 2420.6, high: 2426.77, low: 2419.6, close: 2425.77 },
			{ time: candles[1].time, open: 2426, high: 2427, low: 2420, close: 2421 },
		]);
	});

	it('colours volume by candle direction and leaves a null volume as a whitespace point', () => {
		const volume = toVolumeData(candles, colors);
		expect(volume[0]).toEqual({
			time: candles[0].time,
			value: 10,
			color: 'rgba(0, 110, 80, 0.4)',
		});
		expect(volume[1]).toEqual({ time: candles[1].time });
	});
});

describe('cycleMarkerText (Cycle lane pill)', () => {
	it('collapses repeats and shows at most 3 labels plus +N', () => {
		expect(cycleMarkerText(['MR1E', 'MR1E'])).toBe('MR1E ×2');
		expect(cycleMarkerText(['TpPdL', 'MR2E', 'TpPdL', 'MCEND'])).toBe('TpPdL ×2 MR2E MCEND');
		expect(cycleMarkerText(['TpPdL', 'MR1E', 'MR2E', 'MCEND', '1.SP cMCE'])).toBe(
			'TpPdL MR1E MR2E +2',
		);
		expect(cycleMarkerText(['cMCE'])).toBe('cMCE');
	});
});

describe('originSlots', () => {
	const withOrigin = (clock: string): ChartMarker => ({
		...marker('cycle', '2026-09-01 12:50:00', `o-${clock}`),
		origin: { clock, ms: clockMs(clock), num: '6' },
	});
	const span = [at('2026-09-01 12:00:00'), at('2026-09-01 13:00:00')];

	it('keeps an origin inside the loaded span, bucketed to the candle size', () => {
		expect(originSlots([withOrigin('2026-09-01 12:37:00')], 15, span)).toEqual([
			at('2026-09-01 12:30:00'),
		]);
	});

	it('drops an origin outside the span and a record without an origin', () => {
		expect(originSlots([withOrigin('2026-08-20 09:00:00')], 15, span)).toEqual([]);
		expect(originSlots([marker('pipe', '2026-09-01 12:50:00', 'p')], 15, span)).toEqual([]);
		expect(originSlots([withOrigin('2026-09-01 12:37:00')], 15, [])).toEqual([]);
	});
});

describe('withWhitespaceSlots', () => {
	it('gives a cycle marker in a candle gap its own slot', () => {
		const candles = [candle('2026-09-01 12:30:00', 1, 2, 5)];
		const slots = markerSlots([marker('cycle', '2026-09-01 12:50:00', 'cycle#a')], 15);
		expect(withWhitespaceSlots(toCandleData(candles), slots).map((p) => p.time)).toEqual([
			toChartTime('2026-09-01 12:30:00'),
			toChartTime('2026-09-01 12:45:00'),
		]);
	});

	it('gives a marker in a candle gap its own whitespace slot and never invents a bar', () => {
		const candles = [
			candle('2026-09-01 12:30:00', 1, 2, 5),
			candle('2026-09-01 13:00:00', 2, 3, 5),
		];
		const slots = markerSlots([marker('sst', '2026-09-01 12:47:00', 'a')], 15);
		const data = withWhitespaceSlots(toCandleData(candles), slots);
		expect(data.map((point) => point.time)).toEqual([
			toChartTime('2026-09-01 12:30:00'),
			toChartTime('2026-09-01 12:45:00'),
			toChartTime('2026-09-01 13:00:00'),
		]);
		expect(data[1]).toEqual({ time: toChartTime('2026-09-01 12:45:00') });
	});

	it('adds nothing when the marker bucket already has a candle', () => {
		const candles = [candle('2026-09-01 12:30:00', 1, 2, 5)];
		const slots = markerSlots([marker('pipe', '2026-09-01 12:37:00', 'b')], 15);
		expect(withWhitespaceSlots(toCandleData(candles), slots)).toHaveLength(1);
	});
});
