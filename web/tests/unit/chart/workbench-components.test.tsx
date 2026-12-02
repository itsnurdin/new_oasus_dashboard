// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BarInspector } from '@/app/(dashboard)/chart/_components/bar-inspector';
import { ChartStrip } from '@/app/(dashboard)/chart/_components/chart-strip';
import { MarkerTable } from '@/app/(dashboard)/chart/_components/marker-table';
import { barTooltipOf } from '@/app/(dashboard)/chart/_lib/bar-tooltip';
import { fieldOf, originOf, pipeMarkersOf } from '@/app/(dashboard)/chart/_lib/chart-markers';
import { cycleMarkersOf } from '@/app/(dashboard)/chart/_lib/cycle-events';
import { layerCounts } from '@/app/(dashboard)/chart/_lib/marker-filter';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { clockMs, toChartTime } from '@/lib/chart-view/time-axis';

/** Chart seconds of an ET clock that is known to parse (test data). */
const at = (clock: string): number => toChartTime(clock) as number;

afterEach(cleanup);

/** peth, trading day 25-26 Sep, bar 26 Sep 00:00 ET (15m); clock values ET as stored (D19). */
const BAR = at('2026-09-26 00:00:00');
const ORIGIN_BAR = at('2026-09-25 22:00:00');

const cycle: ChartMarker = {
	id: 'cycle#1',
	kind: 'cycle',
	ms: clockMs('2026-09-26 00:01:00'),
	chart: 'peth',
	tradingDay: '2026-09-26',
	ref: 'peth · 25-26 Sep · 2026-09-26 00:01 ET',
	text: 'MR1E',
	grey: false,
	mc: 'd6d81ff0-1111',
	mr: 'MR1END',
	origin: originOf({ TpPdLtime: '2026-09-25 22:12:00', TpPdLnum: '6' }),
	fields: [
		fieldOf('event', 'MR1E'),
		fieldOf('MC', 'd6d81ff0-1111'),
		fieldOf('MR', 'MR1END'),
		fieldOf('TpPdLnum', '6'),
		fieldOf('TpPdLtime', '2026-09-25 22:12:00'),
	],
};
const pipe: ChartMarker = {
	id: 'pipe#1',
	kind: 'pipe',
	ms: clockMs('2026-09-26 00:01:00'),
	chart: 'peth',
	tradingDay: '2026-09-26',
	ref: 'peth · 25-26 Sep · 2026-09-26 00:01 ET',
	text: 'ResetValid · RR',
	detail: '',
	grey: true,
	mc: 'd6d81ff0-1111',
	mr: 'MR2',
	origin: null,
	fields: [fieldOf('transaction', 'ResetValid · RR'), fieldOf('AQnum', null)],
};
const sst: ChartMarker = {
	id: 'sst#1',
	kind: 'sst',
	ms: clockMs('2026-09-26 03:19:00'),
	chart: 'peth',
	tradingDay: '2026-09-26',
	ref: 'peth · 25-26 Sep · 2026-09-26 03:19 ET',
	text: 'InV FrA2-nMR AC',
	detail: '#tSP-1',
	grey: false,
};

describe('marker origin fields', () => {
	it('reads MC, MR and the TpPdL origin of a pipeline row', () => {
		expect(originOf({ TpPdLtime: ' 2026-09-25 22:12:00 ', TpPdLnum: '6' })).toEqual({
			clock: '2026-09-25 22:12:00',
			ms: clockMs('2026-09-25 22:12:00'),
			num: '6',
		});
		expect(originOf({ TpPdLtime: '' })).toBeNull();
	});

	it('gives a TpPdL anchor no MR (it belongs to the MC, not to the row it was read from)', () => {
		const [anchor] = cycleMarkersOf(
			'peth',
			[
				{
					id: 1,
					cells: {
						time: '2026-09-26 00:01:00',
						MR: 'MR1END',
						MC_id: 'mc',
						TpPdLtime: '2026-09-25 22:12:00',
						TpPdLnum: '6',
					},
				} as never,
			],
			{ from: '2026-09-26', to: '2026-09-26' },
		);
		expect(anchor.text).toBe('TpPdL');
		expect(anchor.mr).toBe('');
		expect(anchor.fields?.find((field) => field.name === 'MR')?.values).toEqual(['—']);
	});

	it('keeps the PIPE helpers exported for the TSP rows', () => {
		expect(typeof pipeMarkersOf).toBe('function');
	});
});

const inspectorProps = {
	chart: 'aeth' as const,
	candle: null,
	tf: 15,
	position: 2,
	detected: 5,
	canPrev: true,
	canNext: false,
	onPrev: () => {},
	onNext: () => {},
	onClose: () => {},
	onJump: () => {},
	canJump: () => true,
};

describe('BarInspector', () => {
	it('asks to pin a bar when nothing is pinned', () => {
		render(<BarInspector {...inspectorProps} content={null} position={null} />);
		const inspector = screen.getByRole('complementary', { name: 'Pinned bar inspector' });
		expect(inspector.textContent).toContain('nothing pinned');
		expect(inspector.textContent).toContain('5 bars with records');
	});

	it('shows the MT5 spread of the pinned bar in points next to its OHLC (D29)', () => {
		const content = barTooltipOf('peth', BAR, 15, null, [cycle, pipe]);
		const pinned = {
			clock: '2026-09-26 00:00:00',
			time: BAR as never,
			open: 1,
			high: 2,
			low: 0.5,
			close: 1.5,
			volume: null,
			spread: 260,
		};
		render(<BarInspector {...inspectorProps} content={content} candle={pinned} />);
		expect(document.querySelector('[data-slot="inspector-ohlc"]')?.textContent).toBe(
			'O 1 · H 2 · L 0.5 · C 1.5 · Vol — · Spread 260 pt',
		);
	});

	it('lists every record of the pinned bar with context, folds empty fields and says so', () => {
		const content = barTooltipOf('peth', BAR, 15, null, [cycle, pipe]);
		render(<BarInspector {...inspectorProps} content={content} />);
		expect(screen.getByText('peth · 25-26 Sep · 2026-09-26 00:00 ET · 15m bar')).toBeTruthy();
		expect(screen.getByText('2 records')).toBeTruthy();
		expect(screen.getByText('bar 2 of 5')).toBeTruthy();
		const records = document.querySelectorAll('[data-slot="inspector-record"]');
		expect(records).toHaveLength(2);
		expect(records[0].getAttribute('aria-label')).toBe(
			'peth · 25-26 Sep · 2026-09-26 00:01 ET',
		);
		expect(screen.getByText('not in Prezone yet')).toBeTruthy();
		expect(screen.getByText('1 empty field (—) folded')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Empty (—)'));
		expect(screen.queryByText('1 empty field (—) folded')).toBeNull();
		expect(screen.getByText('AQnum')).toBeTruthy();
	});

	it('pins the TpPdL origin bar, or says it is outside the loaded range', () => {
		const onJump = vi.fn();
		const content = barTooltipOf('peth', BAR, 15, null, [cycle]);
		const { rerender } = render(
			<BarInspector {...inspectorProps} content={content} onJump={onJump} />,
		);
		fireEvent.click(
			screen.getByRole('button', { name: 'Pin the TpPdL origin bar 2026-09-25 22:12:00 ET' }),
		);
		expect(onJump).toHaveBeenCalledWith(ORIGIN_BAR);
		rerender(<BarInspector {...inspectorProps} content={content} canJump={() => false} />);
		expect(screen.getByText('(outside the loaded range)')).toBeTruthy();
	});

	it('copies the MC id and announces it', async () => {
		const writeText = vi.fn(() => Promise.resolve());
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
		const content = barTooltipOf('peth', BAR, 15, null, [cycle]);
		render(<BarInspector {...inspectorProps} content={content} />);
		fireEvent.click(screen.getByRole('button', { name: 'Copy MC d6d81ff0-1111' }));
		expect(writeText).toHaveBeenCalledWith('d6d81ff0-1111');
		await waitFor(() =>
			expect(screen.getByRole('status').textContent).toBe('Copied MC d6d81ff0-1111'),
		);
	});

	it('says the copy failed when the clipboard API is missing (plain http)', () => {
		Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
		const content = barTooltipOf('peth', BAR, 15, null, [cycle]);
		render(<BarInspector {...inspectorProps} content={content} />);
		fireEvent.click(screen.getByRole('button', { name: 'Copy MC d6d81ff0-1111' }));
		expect(screen.getByRole('status').textContent).toBe(
			'Copy failed (the clipboard needs https) · MC d6d81ff0-1111',
		);
	});

	it('steps with the buttons and the arrow keys, disabled at the ends, and unpins', () => {
		const onPrev = vi.fn();
		const onNext = vi.fn();
		const onClose = vi.fn();
		const content = barTooltipOf('peth', BAR, 15, null, [cycle]);
		render(
			<BarInspector
				{...inspectorProps}
				content={content}
				onPrev={onPrev}
				onNext={onNext}
				onClose={onClose}
			/>,
		);
		expect(
			(screen.getByRole('button', { name: /Next marker/ }) as HTMLButtonElement).disabled,
		).toBe(true);
		fireEvent.click(screen.getByRole('button', { name: /Prev marker/ }));
		const inspector = screen.getByRole('complementary', { name: 'Pinned bar inspector' });
		fireEvent.keyDown(inspector, { key: 'ArrowLeft' });
		fireEvent.keyDown(inspector, { key: 'ArrowRight' });
		expect(onPrev).toHaveBeenCalledTimes(2);
		expect(onNext).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole('button', { name: 'Unpin the bar' }));
		expect(onClose).toHaveBeenCalled();
	});
});

describe('MarkerTable (tabs, search, pin)', () => {
	const markers = [cycle, pipe, sst];
	const base = {
		markers,
		counts: layerCounts(markers),
		layer: 'all' as const,
		query: '',
		onLayer: () => {},
		onQuery: () => {},
		pinned: null,
		barOfMarker: (marker: ChartMarker) =>
			marker.ms === null ? null : at('2026-09-26 00:00:00'),
		onPick: () => {},
		rowHeight: 36,
		label: 'Markers of peth, 25-26 Sep, times in ET',
	};

	it('shows the tab counts and "N of M rows", and reports tab and search changes', () => {
		const onLayer = vi.fn();
		const onQuery = vi.fn();
		render(<MarkerTable {...base} layer="pipe" onLayer={onLayer} onQuery={onQuery} />);
		expect(screen.getByRole('button', { name: 'All 3' })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'PIPE 1' }).getAttribute('aria-pressed')).toBe(
			'true',
		);
		expect(document.querySelector('[data-slot="marker-shown"]')?.textContent).toBe(
			'1 of 3 rows',
		);
		fireEvent.click(screen.getByRole('button', { name: 'Cycle 1' }));
		expect(onLayer).toHaveBeenCalledWith('cycle');
		fireEvent.change(screen.getByRole('searchbox', { name: 'Search markers' }), {
			target: { value: 'd6d8' },
		});
		expect(onQuery).toHaveBeenCalledWith('d6d8');
	});

	it('says how to get every record back when the search matches nothing', () => {
		render(<MarkerTable {...base} query="nothing-like-this" />);
		expect(screen.getByText(/all 3 records stay available/)).toBeTruthy();
	});

	it('pins a row on click and Enter, and marks the rows of the pinned bar', () => {
		const onPick = vi.fn();
		render(<MarkerTable {...base} onPick={onPick} pinned={BAR} />);
		const rows = document.querySelectorAll('[data-slot="marker-row"]');
		expect(rows.length).toBeGreaterThan(0);
		const first = rows[0] as HTMLElement;
		expect(first.getAttribute('data-pinned')).toBe('true');
		expect(first.getAttribute('aria-label')).toBe(
			'peth · 25-26 Sep · 2026-09-26 00:01 ET · Cycle · MR1E · pinned bar',
		);
		expect(first.getAttribute('aria-current')).toBe('true');
		fireEvent.click(first);
		fireEvent.keyDown(first, { key: 'Enter' });
		expect(onPick).toHaveBeenCalledTimes(2);
	});
});

describe('ChartStrip', () => {
	it('shows the pinned bar with an unpin button, the origin, the hint and the counts', () => {
		const onUnpin = vi.fn();
		render(
			<ChartStrip
				pinned="peth · 25-26 Sep · 2026-09-26 00:00 ET · 15m bar (MR1E)"
				origin="TpPdL #6 · 2026-09-25 22:12 ET"
				markers={148}
				candles={1440}
				onUnpin={onUnpin}
			/>,
		);
		const strip = document.querySelector('[data-slot="chart-strip"]');
		expect(strip?.textContent).toContain('Pinned: peth · 25-26 Sep · 2026-09-26 00:00 ET');
		expect(strip?.textContent).toContain('Origin: TpPdL #6 · 2026-09-25 22:12 ET');
		expect(strip?.textContent).toContain('148 markers · 1440 candles');
		expect(strip?.textContent).not.toContain('UTC');
		fireEvent.click(screen.getByRole('button', { name: 'Unpin the bar' }));
		expect(onUnpin).toHaveBeenCalled();
	});
});
