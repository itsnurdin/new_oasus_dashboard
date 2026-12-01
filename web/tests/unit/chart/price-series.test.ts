import { describe, expect, it } from 'vitest';
import {
	cycleMarkerText,
	markerSlots,
	toCandleData,
	toSeriesMarkers,
	toVolumeData,
	withWhitespaceSlots,
} from '@/app/(dashboard)/chart/_lib/price-series';
import type { ChartMarker, MarkerKind } from '@/lib/chart-view/markers';
import type { ChartColors } from '@/lib/chart-view/theme-colors';
import { clockMs, toChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle } from '@/types/pairs';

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

describe('toSeriesMarkers', () => {
	const show = { sst: true, pipe: true, cycle: true, greyTint: true };

	it('puts the peth 1 Sep 12:37 ET record on the 12:30 bar at tf 15 (SST above, PIPE below)', () => {
		const out = toSeriesMarkers(
			[
				marker('sst', '2026-09-01 12:37:00', 'sst#1'),
				marker('pipe', '2026-09-01 12:37:00', 'pipe#1'),
			],
			15,
			colors,
			show,
		);
		const bar = toChartTime('2026-09-01 12:30:00');
		expect(out).toEqual([
			{
				id: 'sst#1',
				time: bar,
				position: 'aboveBar',
				shape: 'circle',
				color: colors.pair.peth,
				text: '',
			},
			{
				id: 'pipe#1',
				time: bar,
				position: 'belowBar',
				shape: 'square',
				color: colors.pair.peth,
				text: '',
			},
		]);
	});

	it('merges the records of one bar and kind into one marker that shows the count', () => {
		const out = toSeriesMarkers(
			[
				marker('sst', '2026-09-01 12:31:00', 'a'),
				marker('sst', '2026-09-01 12:44:00', 'b'),
				marker('sst', '2026-09-01 12:45:00', 'c'),
			],
			15,
			colors,
			show,
		);
		expect(out.map((m) => [m.time, m.text])).toEqual([
			[toChartTime('2026-09-01 12:30:00'), '2'],
			[toChartTime('2026-09-01 12:45:00'), ''],
		]);
	});

	it('sorts by time, skips records without a time and honours the kind toggles', () => {
		const list = [
			marker('pipe', '2026-09-01 13:00:00', 'late'),
			marker('sst', '2026-09-01 12:00:00', 'early'),
			{ ...marker('sst', '2026-09-01 12:00:00', 'nope'), ms: null },
		];
		expect(toSeriesMarkers(list, 1, colors, show).map((m) => m.id)).toEqual(['early', 'late']);
		expect(toSeriesMarkers(list, 1, colors, { ...show, pipe: false }).map((m) => m.id)).toEqual(
			['early'],
		);
	});

	it('greys a PIPE marker only when every record of the bar is not in Prezone yet and the tint is on', () => {
		const grey = [marker('pipe', '2026-09-01 18:00:00', 'g', true)];
		expect(toSeriesMarkers(grey, 15, colors, show)[0].color).toBe(colors.notInPrezone);
		expect(toSeriesMarkers(grey, 15, colors, { ...show, greyTint: false })[0].color).toBe(
			colors.pair.peth,
		);
		const mixed = [...grey, marker('pipe', '2026-09-01 18:05:00', 'n')];
		expect(toSeriesMarkers(mixed, 15, colors, show)[0].color).toBe(colors.pair.peth);
	});
});

describe('toSeriesMarkers: cycle layer', () => {
	const show = { sst: true, pipe: true, cycle: true, greyTint: true };

	it('draws a labelled arrowDown above the bar in the pair colour', () => {
		const out = toSeriesMarkers(
			[{ ...marker('cycle', '2026-09-01 12:37:00', 'cycle#a'), text: 'MR2E' }],
			15,
			colors,
			show,
		);
		expect(out).toEqual([
			{
				id: 'cycle#a',
				time: toChartTime('2026-09-01 12:30:00'),
				position: 'aboveBar',
				shape: 'arrowDown',
				color: colors.pair.peth,
				text: 'MR2E',
			},
		]);
	});

	it('joins the labels of one bar with a space and keeps every label', () => {
		const out = toSeriesMarkers(
			[
				{ ...marker('cycle', '2026-09-01 12:31:00', 'cycle#a'), text: 'MR2E' },
				{ ...marker('cycle', '2026-09-01 12:40:00', 'cycle#b'), text: 'MCEND' },
			],
			15,
			colors,
			show,
		);
		expect(out.map((m) => m.text)).toEqual(['MR2E MCEND']);
	});

	it('collapses repeats and shows at most 3 labels plus +N on the marker', () => {
		expect(cycleMarkerText(['MR1E', 'MR1E'])).toBe('MR1E ×2');
		expect(cycleMarkerText(['TpPdL', 'MR2E', 'TpPdL', 'MCEND'])).toBe('TpPdL ×2 MR2E MCEND');
		expect(cycleMarkerText(['TpPdL', 'MR1E', 'MR2E', 'MCEND', '1.SP cMCE'])).toBe(
			'TpPdL MR1E MR2E +2',
		);
		expect(cycleMarkerText(['cMCE'])).toBe('cMCE');
	});

	it('orders one bar sst < cycle < pipe, then time, and honours the cycle toggle', () => {
		const list = [
			marker('pipe', '2026-09-01 12:31:00', 'pipe#1'),
			{ ...marker('cycle', '2026-09-01 12:32:00', 'cycle#1'), text: 'TpPdL' },
			marker('sst', '2026-09-01 12:33:00', 'sst#1'),
			{ ...marker('cycle', '2026-09-01 12:00:00', 'cycle#0'), text: 'MCEND' },
		];
		expect(toSeriesMarkers(list, 15, colors, show).map((m) => m.id)).toEqual([
			'cycle#0',
			'sst#1',
			'cycle#1',
			'pipe#1',
		]);
		expect(
			toSeriesMarkers(list, 15, colors, { ...show, cycle: false }).map((m) => m.id),
		).toEqual(['sst#1', 'pipe#1']);
	});

	it('never greys a cycle marker (identity colour only)', () => {
		const out = toSeriesMarkers(
			[{ ...marker('cycle', '2026-09-01 18:00:00', 'cycle#g', true), text: 'TpPdL' }],
			15,
			colors,
			show,
		);
		expect(out[0].color).toBe(colors.pair.peth);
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
