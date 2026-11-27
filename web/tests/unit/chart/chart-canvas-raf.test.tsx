// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartCanvas } from '@/components/chart-canvas/chart-canvas';
import type { ChartMarker } from '@/lib/chart-view/markers';
import { clockMs } from '@/lib/chart-view/time-axis';

const W = 800;
const H = 400;
let frames: Array<FrameRequestCallback | null> = [];
let observers = 0;

beforeEach(() => {
	frames = [];
	observers = 0;
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
	vi.stubGlobal('cancelAnimationFrame', (id: number) => {
		frames[id - 1] = null;
	});
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor() {
				observers += 1;
			}
			observe() {}
			disconnect() {}
		},
	);
	vi.stubGlobal('matchMedia', () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}));
	const ctx = new Proxy({} as Record<string, unknown>, {
		get: (target, key) => (key in target ? target[key as string] : () => ({ width: 10 })),
		set: (target, key, value) => {
			target[key as string] = value;
			return true;
		},
	});
	HTMLCanvasElement.prototype.getContext = (() => ctx) as never;
	HTMLElement.prototype.getBoundingClientRect = () =>
		({ width: W, height: H, top: 0, left: 0, right: W, bottom: H, x: 0, y: 0 }) as DOMRect;
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const flush = () => {
	const pending = frames;
	frames = [];
	for (const cb of pending) cb?.(0);
};

const marker: ChartMarker = {
	id: 'sst#peth#1',
	kind: 'sst',
	ms: clockMs('2026-09-08 03:00:00') ?? 0,
	chart: 'peth',
	tradingDay: '2026-09-08',
	ref: 'peth · 7-8 Sep · 2026-09-08 03:00 ET',
	text: 'pass {tag} #tSP-1',
	grey: false,
};

describe('ChartCanvas repaint after a tooltip change', () => {
	it('keeps the resize observer and can still schedule a frame after the tooltip opens', () => {
		render(
			<ChartCanvas
				chart="peth"
				candles={[]}
				markers={[marker]}
				timeframe={15}
				indicators={{ ma: false, ema: false, volume: false, sst: true, pipe: true }}
				tool="cursor"
				window={{
					fromMs: clockMs('2026-09-07 17:00:00') ?? 0,
					toMs: clockMs('2026-09-08 17:00:00') ?? 0,
				}}
				drawings={[]}
				onAddDrawing={() => {}}
				fitToken={0}
				label="Chart peth"
			/>,
		);
		act(flush);
		const canvas = screen.getByLabelText('Chart peth');
		const before = observers;
		let opened = false;
		for (let y = 0; y < H && !opened; y += 6) {
			for (let x = 0; x < W && !opened; x += 6) {
				fireEvent.pointerMove(canvas, { clientX: x, clientY: y, pointerId: 1 });
				act(flush);
				opened = screen.queryByRole('tooltip') !== null;
			}
		}
		expect(opened).toBe(true);
		expect(observers).toBe(before);
		// A frame requested now must be accepted and painted (rafRef was not left non-zero).
		frames = [];
		fireEvent.pointerMove(canvas, { clientX: 1, clientY: 1, pointerId: 1 });
		expect(frames.filter(Boolean).length).toBeGreaterThan(0);
	});
});
