// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartControls, OhlcReadout } from '@/app/(dashboard)/chart/_components/chart-controls';
import { PriceState } from '@/app/(dashboard)/chart/_components/price-state';
import { ProblemError } from '@/lib/api/problem';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { toChartTime } from '@/lib/chart-view/time-axis';
import type { PairCandle, PairCandles } from '@/types/pairs';

/** lightweight-charts is mocked: the test checks how the page drives the documented API (5.3.0 typings). */
const lw = vi.hoisted(() => {
	const series = () => ({ setData: vi.fn(), applyOptions: vi.fn() });
	const pane = () => {
		const element = document.createElement('div');
		return {
			setHeight: vi.fn(),
			setStretchFactor: vi.fn(),
			getHTMLElement: vi.fn(() => element),
		};
	};
	const state = {
		candle: series(),
		volume: series(),
		panes: [pane(), pane(), pane()],
		timeScale: {
			fitContent: vi.fn(),
			applyOptions: vi.fn(),
			width: vi.fn(() => 600),
			timeToCoordinate: vi.fn((time: number) => 100 + (time % 3600) / 60),
			getVisibleLogicalRange: vi.fn(() => ({ from: 0, to: 0.5 })),
			setVisibleLogicalRange: vi.fn(),
			subscribeVisibleLogicalRangeChange: vi.fn(),
			unsubscribeVisibleLogicalRangeChange: vi.fn(),
			subscribeSizeChange: vi.fn(),
			unsubscribeSizeChange: vi.fn(),
		},
		priceScale: { applyOptions: vi.fn() },
		chart: {} as Record<string, ReturnType<typeof vi.fn>>,
	};
	const counter = { added: 0 };
	state.chart = {
		addSeries: vi.fn((definition: { type: string }) =>
			definition.type === 'Candlestick' ? state.candle : state.volume,
		),
		addPane: vi.fn(() => {
			counter.added += 1;
			return state.panes[counter.added];
		}),
		panes: vi.fn(() => state.panes),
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
		counter,
		createChart: vi.fn(() => state.chart),
		createSeriesMarkers: vi.fn(),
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
	lw.counter.added = 0;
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
		spread: null,
	};
}

const candles = [candle('2026-09-01 12:30:00'), candle('2026-09-01 12:45:00')];
const sst: ChartMarker = {
	id: 'sst#peth#1',
	kind: 'sst',
	ms: Date.UTC(2026, 8, 1, 12, 37),
	chart: 'peth',
	tradingDay: '2026-09-01',
	ref: 'peth · 31 Aug-1 Sep · 2026-09-01 12:37 ET',
	text: 'FrA1-nMR AC',
	grey: false,
};
const cycle: ChartMarker = {
	id: 'cycle#peth#mc#MR1E#2026-09-01 12:40',
	kind: 'cycle',
	ms: Date.UTC(2026, 8, 1, 12, 40),
	chart: 'peth',
	tradingDay: '2026-09-01',
	ref: 'peth · 31 Aug-1 Sep · 2026-09-01 12:40 ET',
	text: 'MR1E',
	grey: false,
	mc: 'd6d81ff0',
	origin: { clock: '2026-09-01 12:46:00', ms: Date.UTC(2026, 8, 1, 12, 46), num: '6' },
};
const markers = [sst, cycle];
const bar0 = candles[0].time as number;
const bar1 = candles[1].time as number;
const byBar = new Map<number, readonly ChartMarker[]>([[bar0, markers]]);
const baseProps = {
	chart: 'peth' as const,
	candles,
	byBar,
	laneByBar: byBar,
	markers,
	tf: 15 as const,
	showVolume: true,
	greyTint: true,
	cycleTitle: 'Cycle events',
	cycleOn: true,
	fitToken: 0,
	label: 'Chart peth, 31 Aug-1 Sep',
	hover: null,
	pinned: null,
	focus: null,
	candleAt: (time: number) => candles.find((item) => item.time === time) ?? null,
	onHover: () => {},
	onClickBar: () => {},
};

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 40));
	});

describe('PriceChart (lightweight-charts 5.3.0, workbench D28)', () => {
	it('creates one chart without the in-canvas logo (credit in the legend, D29) and the ET crosshair label', () => {
		render(<PriceChart {...baseProps} />);
		expect(lw.createChart).toHaveBeenCalledTimes(1);
		const options = (lw.createChart.mock.calls[0] as unknown[])[1] as {
			autoSize: boolean;
			layout: { attributionLogo: boolean };
			localization: { timeFormatter: (time: number) => string };
		};
		expect(options.autoSize).toBe(true);
		expect(options.layout.attributionLogo).toBe(false);
		expect(
			options.localization.timeFormatter(toChartTime('2026-09-01 12:37:00') as number),
		).toBe('2026-09-01 12:37 ET · 31 Aug-1 Sep');
		expect(screen.getByRole('figure', { name: baseProps.label })).toBeTruthy();
	});

	it('keeps the candles clean: candles + volume, two lane panes, no series markers', () => {
		render(<PriceChart {...baseProps} />);
		const kinds = lw.state.chart.addSeries.mock.calls.map(
			(call) => (call[0] as { type: string }).type,
		);
		expect(kinds).toEqual(['Candlestick', 'Histogram']);
		expect(lw.state.chart.addPane).toHaveBeenCalledTimes(2);
		expect(lw.state.chart.addPane).toHaveBeenCalledWith(true);
		expect(lw.state.panes[0].setStretchFactor).toHaveBeenCalledWith(400);
		expect(lw.state.panes[1].setStretchFactor).toHaveBeenCalledWith(82);
		expect(lw.state.panes[2].setStretchFactor).toHaveBeenCalledWith(52);
		expect(lw.createSeriesMarkers).not.toHaveBeenCalled();
		const data = lw.state.candle.setData.mock.calls.at(-1)?.[0] as { time: number }[];
		expect(data.map((point) => point.time)).toEqual([bar0, bar1]);
		expect(lw.state.volume.setData).toHaveBeenCalled();
		expect(lw.state.timeScale.fitContent).toHaveBeenCalled();
	});

	it('adds a whitespace slot for an in-span TpPdL origin without a candle, never one outside the span', () => {
		const inside: ChartMarker = {
			...cycle,
			ms: Date.UTC(2026, 8, 1, 12, 45),
			origin: { clock: '2026-09-01 12:40:00', ms: Date.UTC(2026, 8, 1, 12, 40), num: '6' },
		};
		const outside: ChartMarker = {
			...cycle,
			id: 'far',
			ms: Date.UTC(2026, 8, 1, 12, 45),
			origin: { clock: '2026-08-20 09:00:00', ms: Date.UTC(2026, 7, 20, 9), num: '2' },
		};
		render(<PriceChart {...baseProps} tf={5} markers={[inside, outside]} />);
		const data = lw.state.candle.setData.mock.calls.at(-1)?.[0] as { time: number }[];
		expect(data.map((point) => point.time)).toEqual([
			bar0,
			toChartTime('2026-09-01 12:40:00'),
			bar1,
		]);
	});

	it('hides the volume series when the toggle is off', () => {
		render(<PriceChart {...baseProps} showVolume={false} />);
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

	it('removes the chart on unmount and drops every handler', () => {
		const { unmount } = render(<PriceChart {...baseProps} />);
		const handler = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0];
		unmount();
		expect(lw.state.chart.unsubscribeCrosshairMove).toHaveBeenCalledWith(handler);
		expect(lw.state.chart.unsubscribeClick).toHaveBeenCalled();
		expect(lw.state.timeScale.unsubscribeVisibleLogicalRangeChange).toHaveBeenCalled();
		expect(lw.state.timeScale.unsubscribeSizeChange).toHaveBeenCalled();
		expect(lw.state.chart.remove).toHaveBeenCalledTimes(1);
	});

	it('reports hover and click through the crosshair and click handlers', () => {
		const onHover = vi.fn();
		const onClickBar = vi.fn();
		render(<PriceChart {...baseProps} onHover={onHover} onClickBar={onClickBar} />);
		const move = lw.state.chart.subscribeCrosshairMove.mock.calls[0]?.[0] as (
			p: unknown,
		) => void;
		const click = lw.state.chart.subscribeClick.mock.calls[0]?.[0] as (p: unknown) => void;
		act(() => move({ time: bar0, point: { x: 40, y: 60 }, seriesData: new Map() }));
		expect(onHover).toHaveBeenLastCalledWith(
			expect.objectContaining({ time: bar0, x: 40, y: 60 }),
		);
		act(() => move({ time: undefined, point: undefined, seriesData: new Map() }));
		expect(onHover).toHaveBeenLastCalledWith(null);
		vi.useFakeTimers();
		try {
			act(() => click({ time: bar1, point: { x: 50, y: 60 }, seriesData: new Map() }));
			expect(onClickBar).not.toHaveBeenCalled();
			act(() => vi.advanceTimersByTime(300));
			expect(onClickBar).toHaveBeenLastCalledWith(bar1);
			act(() => click({ time: undefined, point: undefined, seriesData: new Map() }));
			act(() => vi.advanceTimersByTime(300));
			expect(onClickBar).toHaveBeenLastCalledWith(null);
		} finally {
			vi.useRealTimers();
		}
	});

	it('a double-click resets the zoom and never pins the bar under it', () => {
		const onClickBar = vi.fn();
		const { container } = render(<PriceChart {...baseProps} onClickBar={onClickBar} />);
		const click = lw.state.chart.subscribeClick.mock.calls[0]?.[0] as (p: unknown) => void;
		const host = container.querySelector('[data-slot="price-chart"] > div') as HTMLElement;
		vi.useFakeTimers();
		try {
			act(() => click({ time: bar0, point: { x: 50, y: 60 }, seriesData: new Map() }));
			act(() => click({ time: bar0, point: { x: 50, y: 60 }, seriesData: new Map() }));
			act(() => {
				host.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
			});
			act(() => vi.advanceTimersByTime(300));
		} finally {
			vi.useRealTimers();
		}
		expect(onClickBar).not.toHaveBeenCalled();
		expect(lw.state.timeScale.fitContent).toHaveBeenCalled();
	});

	it('locks the pane separators (the lane heights are stretch factors)', () => {
		render(<PriceChart {...baseProps} />);
		const options = (lw.createChart.mock.calls[0] as unknown[])[1] as {
			layout: { panes: { enableResize: boolean } };
		};
		expect(options.layout.panes.enableResize).toBe(false);
	});

	it('hides the TpPdL bridge with the Cycle layer', async () => {
		const { container, rerender } = render(<PriceChart {...baseProps} pinned={bar0} />);
		await settle();
		rerender(<PriceChart {...baseProps} pinned={bar0} cycleOn={false} />);
		expect(container.querySelector('[data-slot="origin-bridge"]')).toBeNull();
	});

	it('shows the pointer-transparent hover card of a bar with records: context, close / vol, origin, detections', () => {
		render(
			<PriceChart
				{...baseProps}
				hover={{ time: bar0, x: 40, y: 60, width: 800, height: 560 }}
			/>,
		);
		const card = screen.getByRole('tooltip');
		expect(card.textContent).toContain('peth · 31 Aug-1 Sep · 2026-09-01 12:30 ET · 15m bar');
		expect(card.textContent).toContain('2425.77 · 5');
		expect(card.textContent).toContain('TpPdL #6 · 12:46 ET');
		expect(card.textContent).toContain('1 SST');
		expect(card.textContent).toContain('1 Cycle');
		expect(card.textContent).toContain('FrA1-nMR AC');
		expect(card.textContent).toContain('MR1E');
		expect(card.textContent).toContain('2 records on this bar · click to pin and inspect all');
		expect(card.textContent).not.toContain('UTC');
		expect(card.className).toContain('pointer-events-none');
	});

	it('shows no card on a bar without records (the OHLCV readout covers it)', () => {
		render(
			<PriceChart
				{...baseProps}
				hover={{ time: bar1, x: 40, y: 60, width: 800, height: 560 }}
			/>,
		);
		expect(screen.queryByRole('tooltip')).toBeNull();
	});

	it('draws the Cycle pill, the lanes and the pinned line (aria-hidden overlay)', async () => {
		const { container } = render(<PriceChart {...baseProps} pinned={bar0} />);
		await settle();
		expect(container.querySelector('[data-slot="cycle-pill"]')?.textContent).toBe('MR1E');
		expect(container.querySelector('[data-slot="density-lane"]')).toBeTruthy();
		expect(container.querySelector('[data-slot="pinned-line"]')).toBeTruthy();
		expect(
			container.querySelector('[data-slot="cycle-lane"]')?.getAttribute('aria-hidden'),
		).toBe('true');
		expect(lw.state.timeScale.subscribeVisibleLogicalRangeChange).toHaveBeenCalled();
	});

	it('brings a bar pinned from outside into view when it is off-screen', () => {
		render(<PriceChart {...baseProps} focus={{ time: bar1, seq: 1 }} pinned={bar1} />);
		expect(lw.state.timeScale.setVisibleLogicalRange).toHaveBeenCalled();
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

	it('D50: an empty window inside a documented hole carries the `data gap` pill; without a note none', () => {
		const note =
			'display rule D50: no data: US DST change day, Nov data starts cold at TD 11-02; x';
		const { container, rerender } = render(
			<PriceState
				chart="aeth"
				rangeText="31 Oct-1 Nov"
				series={series()}
				error={null}
				gapNote={note}
				onRetry={() => {}}
			/>,
		);
		const pill = container.querySelector('[data-slot="data-gap-pill"]');
		expect(pill?.firstChild?.textContent).toBe('data gap');
		expect(pill?.getAttribute('title')).toBe(note);
		expect(screen.getByText('No candles for aeth · 31 Oct-1 Nov')).toBeTruthy();
		rerender(
			<PriceState
				chart="aeth"
				rangeText="31 Oct-1 Nov"
				series={series()}
				error={null}
				onRetry={() => {}}
			/>,
		);
		expect(container.querySelector('[data-slot="data-gap-pill"]')).toBeNull();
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

const controlProps = {
	timeframe: 15 as const,
	onTimeframe: () => {},
	show: { volume: true, sst: true, pipe: true, cycle: true },
	counts: { sst: 3, pipe: 12, cycle: 7 },
	onToggle: () => {},
	hasPrice: true,
	onFit: () => {},
	families: [
		{ value: 'all', label: 'All cycles', count: 7 },
		{ value: 'TpPdL', label: 'TpPdL anchor', count: 2 },
		{ value: 'MR1', label: 'MR1 / MR1E / MR1+0', count: 5 },
	],
	family: 'all',
	onFamily: () => {},
	readout: null,
};

describe('ChartControls', () => {
	it('offers tf 1/5/15/60/240 and reports the minutes', () => {
		const onTimeframe = vi.fn();
		render(<ChartControls {...controlProps} onTimeframe={onTimeframe} />);
		for (const name of ['1m', '5m', '15m', '1h', '4h']) {
			expect(screen.getByRole('button', { name })).toBeTruthy();
		}
		expect(screen.getByRole('button', { name: '15m' }).getAttribute('aria-pressed')).toBe(
			'true',
		);
		fireEvent.click(screen.getByRole('button', { name: '4h' }));
		expect(onTimeframe).toHaveBeenCalledWith(240);
	});

	it('shows the record count on each layer pill and disables Volume without candles', () => {
		const onToggle = vi.fn();
		render(<ChartControls {...controlProps} onToggle={onToggle} hasPrice={false} />);
		expect((screen.getByRole('button', { name: /Volume/ }) as HTMLButtonElement).disabled).toBe(
			true,
		);
		expect(screen.getByRole('button', { name: 'SST 3' })).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'PIPE 12' }));
		expect(onToggle).toHaveBeenCalledWith('pipe');
		fireEvent.click(screen.getByRole('button', { name: 'Cycle 7' }));
		expect(onToggle).toHaveBeenCalledWith('cycle');
	});

	it('filters the Cycle lane by family, with counts', () => {
		const onFamily = vi.fn();
		render(<ChartControls {...controlProps} onFamily={onFamily} />);
		const select = screen.getByLabelText('Cycle event type') as HTMLSelectElement;
		expect([...select.options].map((option) => option.textContent)).toEqual([
			'All cycles (7)',
			'TpPdL anchor (2)',
			'MR1 / MR1E / MR1+0 (5)',
		]);
		fireEvent.change(select, { target: { value: 'MR1' } });
		expect(onFamily).toHaveBeenCalledWith('MR1');
	});
});

describe('OhlcReadout', () => {
	it('prints OHLC with the ET stamp and a dash for a missing MT5 volume', () => {
		const { container } = render(
			<OhlcReadout
				chart="peth"
				stamp="2026-09-01 12:30 ET"
				candle={{ ...candles[0], volume: null }}
			/>,
		);
		const readout = container.querySelector('[data-slot="ohlc-readout"]');
		expect(readout?.textContent).toContain('2026-09-01 12:30 ET');
		expect(readout?.textContent).toContain('O 2420.6');
		expect(readout?.textContent).toContain('Vol —');
	});

	it('prints the MT5 spread in points, a dash when missing, and says Polygon has none', () => {
		const { container, rerender } = render(
			<OhlcReadout
				chart="aeth"
				stamp="2026-09-01 12:30 ET"
				candle={{ ...candles[0], spread: 260 }}
			/>,
		);
		const readout = () => container.querySelector('[data-slot="ohlc-readout"]')?.textContent;
		expect(readout()).toContain('Spread 260 pt');
		rerender(
			<OhlcReadout
				chart="abtc"
				stamp="2026-09-01 12:30 ET"
				candle={{ ...candles[0], spread: 0 }}
			/>,
		);
		expect(readout()).toContain('Spread 0 pt');
		rerender(
			<OhlcReadout
				chart="fxeth"
				stamp="2026-09-01 12:30 ET"
				candle={{ ...candles[0], spread: null }}
			/>,
		);
		expect(readout()).toContain('Spread —');
		rerender(
			<OhlcReadout
				chart="peth"
				stamp="2026-09-01 12:30 ET"
				candle={{ ...candles[0], spread: null }}
			/>,
		);
		expect(readout()).toContain('Spread no spread (Polygon)');
	});

	it('says when the bar has no candle', () => {
		render(<OhlcReadout chart="peth" stamp="2026-09-01 12:40 ET" candle={null} />);
		expect(screen.getByText('no candle in this bar')).toBeTruthy();
	});
});
