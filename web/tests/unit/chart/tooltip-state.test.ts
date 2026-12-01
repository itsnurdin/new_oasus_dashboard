import { describe, expect, it } from 'vitest';
import { tooltipBox } from '@/app/(dashboard)/chart/_lib/bar-tooltip';
import {
	type BarHover,
	INITIAL_TOOLTIP,
	shownBar,
	tooltipReducer,
} from '@/app/(dashboard)/chart/_lib/tooltip-state';

const bar = (time: number, x = 100): BarHover => ({ time, ohlc: null, x, width: 900 });

describe('tooltipReducer (hover and pin)', () => {
	it('follows the crosshair while nothing is pinned', () => {
		const state = tooltipReducer(INITIAL_TOOLTIP, { type: 'move', hover: bar(1) });
		expect(shownBar(state)).toEqual({ bar: bar(1), pinned: false });
		expect(shownBar(tooltipReducer(state, { type: 'move', hover: null }))).toBeNull();
	});

	it('pins the clicked bar; hovering another bar does not move it', () => {
		let state = tooltipReducer(INITIAL_TOOLTIP, { type: 'click', hover: bar(1) });
		state = tooltipReducer(state, { type: 'move', hover: bar(2, 300) });
		expect(shownBar(state)).toEqual({ bar: bar(1), pinned: true });
		state = tooltipReducer(state, { type: 'move', hover: null });
		expect(shownBar(state)).toEqual({ bar: bar(1), pinned: true });
	});

	it('a click on another bar pins that bar; a click off any bar unpins', () => {
		let state = tooltipReducer(INITIAL_TOOLTIP, { type: 'click', hover: bar(1) });
		state = tooltipReducer(state, { type: 'click', hover: bar(2) });
		expect(shownBar(state)?.bar.time).toBe(2);
		state = tooltipReducer(state, { type: 'click', hover: null });
		expect(state.pinned).toBeNull();
	});

	it('unpin (Escape, close button, click outside) falls back to the hovered bar', () => {
		let state = tooltipReducer(INITIAL_TOOLTIP, { type: 'click', hover: bar(1) });
		state = tooltipReducer(state, { type: 'move', hover: bar(2) });
		state = tooltipReducer(state, { type: 'unpin' });
		expect(shownBar(state)).toEqual({ bar: bar(2), pinned: false });
	});

	it('reset clears hover and pin (chart, tf or data changed)', () => {
		let state = tooltipReducer(INITIAL_TOOLTIP, { type: 'click', hover: bar(1) });
		state = tooltipReducer(state, { type: 'move', hover: bar(2) });
		expect(tooltipReducer(state, { type: 'reset' })).toEqual(INITIAL_TOOLTIP);
	});

	it('never mutates the previous state', () => {
		const before = tooltipReducer(INITIAL_TOOLTIP, { type: 'move', hover: bar(1) });
		const frozen = Object.freeze({ ...before });
		tooltipReducer(frozen, { type: 'click', hover: bar(2) });
		expect(frozen.pinned).toBeNull();
	});
});

describe('tooltipBox (clamped left anchor)', () => {
	it('fits a narrow figure (328 px): width 312, always 8 from the left', () => {
		for (const x of [4, 164, 324]) {
			expect(tooltipBox(x, 328)).toEqual({ left: 8, width: 312 });
		}
	});

	it('figure 500 px: right of the cursor in the left half, left of it in the right half, clamped', () => {
		expect(tooltipBox(10, 500)).toEqual({ left: 26, width: 320 });
		expect(tooltipBox(250, 500)).toEqual({ left: 172, width: 320 });
		expect(tooltipBox(260, 500)).toEqual({ left: 8, width: 320 });
		expect(tooltipBox(495, 500)).toEqual({ left: 159, width: 320 });
	});

	it('figure 900 px: follows the cursor and stays inside', () => {
		expect(tooltipBox(0, 900)).toEqual({ left: 16, width: 320 });
		expect(tooltipBox(450, 900)).toEqual({ left: 466, width: 320 });
		expect(tooltipBox(451, 900)).toEqual({ left: 115, width: 320 });
		expect(tooltipBox(899, 900)).toEqual({ left: 563, width: 320 });
		expect(tooltipBox(890, 900).left + 320).toBeLessThanOrEqual(900 - 8);
	});
});
