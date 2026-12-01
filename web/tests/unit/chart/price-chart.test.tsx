// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartControls } from '@/app/(dashboard)/chart/_components/chart-controls';
import { PriceState } from '@/app/(dashboard)/chart/_components/price-state';
import { ProblemError } from '@/lib/api/problem';
import { toChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle, PairCandles } from '@/types/pairs';

/** lightweight-charts is mocked: the test checks how the page drives the documented API (5.3.0 typings). */
const lw = vi.hoisted(() => {
	const series = () => ({ setData: vi.fn(), applyOptions: vi.fn() });
	const state = {
		candle: series(),
		volume: series(),
		markers: { setMarkers: vi.fn(), detach: vi.fn() },
		timeScale: { fitContent: vi.fn(), applyOptions: vi.fn() },
		priceScale: { applyOptions: vi.fn() },
		chart: {} as Record<string, ReturnType<typeof vi.fn>>,
	};
	state.chart = {
		addSeries: vi.fn((definition: { type: string }) =>
			definition.type === 'Candlestick' ? state.candle : state.volume,
		),
		applyOptions: vi.fn(),
		timeScale: vi.fn(() => state.timeScale),
		priceScale: vi.fn(() => state.priceScale),
		remove: vi.fn(),
		subscribeCrosshairMove: vi.fn(),
		unsubscribeCrosshairMove: vi.fn(),
		subscribeClick: vi.fn(),
		unsubscribeClick: vi.fn(),
	};
	return {
		state,
		createChart: vi.fn(() => state.chart),
		createSeriesMarkers: vi.fn(() => state.markers),
	};
});

vi.mock('lightweight-charts', () => ({
	createChart: lw.createChart,
	createSeriesMarkers: lw.createSeriesMarkers,
	CandlestickSeries: { type: 'Candlestick' },
	HistogramSeries: { type: 'Histogram' },
	ColorType: { Solid: 'solid' },
}));

const { PriceChart } = await import('@/app/(dashboard)/chart/_components/price-chart');

afterEach(cleanup);
beforeEach(() => {
	vi.clearAllMocks();
});

function candle(clock: string): PairCandle {
	return {
		clock,
		time: toChartTime(clock) as PairCandle['time'],
		open: 2420.6,
		high: 2426,
		low: 2420,
		close: 2425.77,
		volume: 5,
	};
}

const candles = [candle('2026-09-01 12:30:00'), candle('2026-09-01 12:45:00')];
const markers = [
	{
		id: 'sst#peth#1',
		kind: 'sst' as const,
		ms: Date.UTC(2026, 8, 1, 12, 37),
		chart: 'peth' as const,
		tradingDay: '2026-09-01',
		ref: 'peth · 31 Aug-1 Sep · 2026-09-01 12:37 ET',
		text: 'FrA1-nMR AC',
		grey: false,
	},
];
const baseProps = {
	chart: 'peth' as const,
	candles,
	markers,
	tf: 15 as const,
	show: { volume: true, sst: true, pipe: true, cycle: true },
	greyTint: true,
	fitToken: 0,
	label: 'Chart peth, 31 Aug-1 Sep',
};

describe('PriceChart (lightweight-charts 5.3.0)', () => {
	it('creates one chart with the attribution logo on and the ET crosshair label', () => {
		render(<PriceChart {...baseProps} />);
		expect(lw.createChart).toHaveBeenCalledTimes(1);
		const options = (lw.createChart.mock.calls[0] as unknown[])[1] as {
			autoSize: boolean;
			layout: { attributionLogo: boolean };
			localization: { timeFormatter: (time: number) => string };
		};
		expect(options.autoSize).toBe(true);
		expect(options.layout.attributionLogo).toBe(true);
		expect(
			options.localization.timeFormatter(toChartTime('2026-09-01 12:37:00') as number),
		).toBe('2026-09-01 12:37 ET · 31 Aug-1 Sep');
		expect(screen.getByRole('figure', { name: baseProps.label })).toBeTruthy();
	});

	it('adds a candlestick and a volume histogram series and feeds them', () => {
		render(<PriceChart {...baseProps} />);
		const kinds = lw.state.chart.addSeries.mock.calls.map(
			(call) => (call[0] as { type: string }).type,
		);
		expect(kinds).toEqual(['Candlestick', 'Histogram']);
		expect(lw.state.candle.setData).toHaveBeenLastCalledWith([
			expect.objectContaining({ time: candles[0].time, open: 2420.6, close: 2425.77 }),
			expect.objectContaining({ time: candles[1].time }),
		]);
		expect(lw.state.volume.setData).toHaveBeenCalled();
		expect(lw.state.timeScale.fitContent).toHaveBeenCalled();
	});

	it('places the markers through createSeriesMarkers on the candle series', () => {
		render(<PriceChart {...baseProps} />);
		expect(lw.createSeriesMarkers).toHaveBeenCalledWith(lw.state.candle, []);
		const last = lw.state.markers.setMarkers.mock.calls.at(-1)?.[0] as { time: number }[];
		expect(last).toHaveLength(1);
		expect(last[0].time).toBe(toChartTime('2026-09-01 12:30:00'));
	});

	it('hides the volume series when the toggle is off', () => {
		render(
			<PriceChart
				{...baseProps}
				show={{ volume: false, sst: true, pipe: true, cycle: true }}
			/>,
		);
		expect(lw.state.volume.applyOptions).toHaveBeenLastCalledWith({ visible: false });
	});

	it('re-applies the token colours when the theme class changes', async () => {
		render(<PriceChart {...baseProps} />);
		const before = lw.state.chart.applyOptions.mock.calls.length;
		await act(async () => {
			document.documentElement.classList.add('dark');
			await new Promise((resolve) => setTimeout(resolve, 0));
		});
		expect(lw.state.chart.applyOptions.mock.calls.length).toBeGreaterThan(before);
		document.documentElement.classList.remove('dark');
	});

	it('removes the chart on unmount and drops the crosshair handler', () => {
		const { unmount } = render(<PriceChart {...baseProps} />);
		const handler = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0];
		unmount();
		expect(lw.state.chart.unsubscribeCrosshairMove).toHaveBeenCalledWith(handler);
		expect(lw.state.chart.unsubscribeClick).toHaveBeenCalled();
		expect(lw.state.chart.remove).toHaveBeenCalledTimes(1);
	});

	it('shows a pointer-transparent tooltip for the hovered bar: context, OHLC and every record', () => {
		render(<PriceChart {...baseProps} />);
		const handler = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0] as (
			param: unknown,
		) => void;
		expect(screen.queryByRole('tooltip')).toBeNull();
		act(() =>
			handler({
				time: candles[0].time,
				point: { x: 40, y: 60 },
				seriesData: new Map([[lw.state.candle, { ...candles[0] }]]),
			}),
		);
		const tooltip = screen.getByRole('tooltip');
		expect(tooltip.textContent).toContain(
			'peth · 31 Aug-1 Sep · 2026-09-01 12:30 ET · 15m bar',
		);
		expect(tooltip.textContent).toContain('Click to pin');
		expect(tooltip.textContent).toContain('O 2420.6');
		expect(tooltip.textContent).toContain('C 2425.77');
		expect(tooltip.textContent).toContain('FrA1-nMR AC');
		expect(tooltip.textContent).toContain('1 record');
		expect(tooltip.className).toContain('pointer-events-none');
		act(() => handler({ time: undefined, point: undefined, seriesData: new Map() }));
		expect(screen.queryByRole('tooltip')).toBeNull();
	});

	it('pins the clicked bar: focusable, named with the context ref, closed by Escape or the close button', () => {
		render(<PriceChart {...baseProps} />);
		const move = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0] as (
			p: unknown,
		) => void;
		const click = lw.state.chart.subscribeClick.mock.calls[0]?.[0] as (p: unknown) => void;
		const at = (index: 0 | 1) => ({
			time: candles[index].time,
			point: { x: 40, y: 60 },
			seriesData: new Map([[lw.state.candle, { ...candles[index] }]]),
		});
		act(() => click(at(0)));
		const pinned = screen.getByRole('dialog', {
			name: 'Pinned bar · peth · 31 Aug-1 Sep · 2026-09-01 12:30 ET · 15m bar',
		});
		expect(pinned.className).toContain('pointer-events-auto');
		const list = screen.getByRole('group', { name: /Records · peth · 31 Aug-1 Sep/ });
		expect(list.getAttribute('tabindex')).toBe('0');
		expect(list.className).toContain('overflow-y-auto');
		// Hovering another bar does not move a pinned tooltip.
		act(() => move(at(1)));
		expect(screen.getByRole('dialog').textContent).toContain('12:30 ET');
		fireEvent.keyDown(document, { key: 'Escape' });
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.getByRole('tooltip').textContent).toContain('12:45 ET');

		act(() => click(at(0)));
		fireEvent.click(screen.getByRole('button', { name: 'Close pinned bar details' }));
		expect(screen.queryByRole('dialog')).toBeNull();

		act(() => click(at(0)));
		fireEvent.pointerDown(document.body);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('drops hover and pin when the candle size changes', () => {
		const { rerender } = render(<PriceChart {...baseProps} />);
		const click = lw.state.chart.subscribeClick.mock.calls[0]?.[0] as (p: unknown) => void;
		act(() =>
			click({
				time: candles[0].time,
				point: { x: 40, y: 60 },
				seriesData: new Map([[lw.state.candle, { ...candles[0] }]]),
			}),
		);
		expect(screen.getByRole('dialog')).toBeTruthy();
		rerender(<PriceChart {...baseProps} tf={60} />);
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	it('shows only the OHLC line on a bar without records', () => {
		render(<PriceChart {...baseProps} />);
		const handler = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0] as (
			param: unknown,
		) => void;
		act(() =>
			handler({
				time: candles[1].time,
				point: { x: 40, y: 60 },
				seriesData: new Map([[lw.state.candle, { ...candles[1] }]]),
			}),
		);
		const tooltip = screen.getByRole('tooltip');
		expect(tooltip.textContent).toContain('2026-09-01 12:45 ET');
		expect(tooltip.textContent).toContain('H 2426');
		expect(tooltip.textContent).not.toContain('record');
		expect(tooltip.textContent).not.toContain('Click to pin');
	});
});

describe('PriceState', () => {
	const series = (extra: Partial<PairCandles> = {}): PairCandles => ({
		chart: 'aeth',
		tf: 60,
		from: '2026-10-05',
		to: '2026-10-05',
		total: 0,
		first: '2026-08-31 17:00:00',
		last: '2026-09-30 16:59:00',
		candles: [],
		...extra,
	});

	it('names chart and trading day when the window has no candle, with the stored span', () => {
		render(
			<PriceState
				chart="aeth"
				rangeText="4-5 Oct"
				series={series()}
				error={null}
				onRetry={() => {}}
			/>,
		);
		expect(screen.getByText('No candles for aeth · 4-5 Oct')).toBeTruthy();
		expect(screen.getByText(/2026-08-31 17:00 ET/)).toBeTruthy();
	});

	it('says no minute is stored when the chart has none', () => {
		render(
			<PriceState
				chart="abtc"
				rangeText="7-8 Sep"
				series={series({ chart: 'abtc', first: null, last: null })}
				error={null}
				onRetry={() => {}}
			/>,
		);
		expect(screen.getByText(/No minute of abtc is stored/)).toBeTruthy();
	});

	it('shows the 503 price-feed state per chart and trading day', () => {
		const error = new ProblemError({ status: 503, detail: 'price feed not loaded' });
		render(
			<PriceState
				chart="peth"
				rangeText="7-8 Sep"
				series={undefined}
				error={error}
				onRetry={() => {}}
			/>,
		);
		expect(screen.getByText('Price feed not loaded · peth · 7-8 Sep')).toBeTruthy();
	});

	it('shows any other error with its problem text, the chart and trading day, and a retry', () => {
		const onRetry = vi.fn();
		const error = new ProblemError({
			status: 422,
			title: 'Unprocessable Entity',
			detail: 'window exceeds 31 trading days',
		});
		render(
			<PriceState
				chart="peth"
				rangeText="1 Sep-2 Oct"
				series={undefined}
				error={error}
				onRetry={onRetry}
			/>,
		);
		expect(screen.getByText(/Price chart of peth · 1 Sep-2 Oct/)).toBeTruthy();
		expect(screen.getByText('window exceeds 31 trading days')).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
		expect(onRetry).toHaveBeenCalled();
	});

	it('renders nothing when there are candles', () => {
		const { container } = render(
			<PriceState
				chart="peth"
				rangeText="7-8 Sep"
				series={series({ candles, total: 2 })}
				error={null}
				onRetry={() => {}}
			/>,
		);
		expect(container.textContent).toBe('');
	});
});

describe('ChartControls', () => {
	it('offers tf 1/5/15/60/240 and reports the minutes', () => {
		const onTimeframe = vi.fn();
		render(
			<ChartControls
				timeframe={15}
				onTimeframe={onTimeframe}
				show={{ volume: true, sst: true, pipe: true, cycle: true }}
				onToggle={() => {}}
				hasPrice
				onFit={() => {}}
			/>,
		);
		for (const name of ['1m', '5m', '15m', '1h', '4h']) {
			expect(screen.getByRole('button', { name })).toBeTruthy();
		}
		expect(screen.getByRole('button', { name: '15m' }).getAttribute('aria-pressed')).toBe(
			'true',
		);
		fireEvent.click(screen.getByRole('button', { name: '4h' }));
		expect(onTimeframe).toHaveBeenCalledWith(240);
	});

	it('disables Volume without candles and keeps the marker toggles usable', () => {
		const onToggle = vi.fn();
		render(
			<ChartControls
				timeframe={15}
				onTimeframe={() => {}}
				show={{ volume: true, sst: true, pipe: true, cycle: true }}
				onToggle={onToggle}
				hasPrice={false}
				onFit={() => {}}
			/>,
		);
		expect((screen.getByRole('button', { name: /Volume/ }) as HTMLButtonElement).disabled).toBe(
			true,
		);
		fireEvent.click(screen.getByRole('button', { name: /PIPE markers/ }));
		expect(onToggle).toHaveBeenCalledWith('pipe');
		fireEvent.click(screen.getByRole('button', { name: /Cycle markers/ }));
		expect(onToggle).toHaveBeenCalledWith('cycle');
	});
});
