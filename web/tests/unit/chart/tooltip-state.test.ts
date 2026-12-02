import { describe, expect, it } from 'vitest';
import {
	type BarHover,
	INITIAL_WORKBENCH,
	readoutBar,
	workbenchReducer,
} from '@/app/(dashboard)/chart/_lib/tooltip-state';

const hover = (time: number): BarHover => ({ time, x: 100, y: 50, width: 900, height: 560 });

describe('workbenchReducer (hover, pin, focus)', () => {
	it('follows the crosshair and leaves the pin alone', () => {
		const state = workbenchReducer(INITIAL_WORKBENCH, { type: 'move', hover: hover(1) });
		expect(state.hover?.time).toBe(1);
		expect(state.pinned).toBeNull();
		expect(workbenchReducer(state, { type: 'move', hover: null }).hover).toBeNull();
	});

	it('pins a clicked bar; a click off any bar keeps the pin', () => {
		const pinned = workbenchReducer(INITIAL_WORKBENCH, { type: 'click', time: 5 });
		expect(pinned.pinned).toBe(5);
		expect(pinned.focus).toBeNull();
		expect(workbenchReducer(pinned, { type: 'click', time: null })).toBe(pinned);
		expect(workbenchReducer(pinned, { type: 'click', time: 7 }).pinned).toBe(7);
	});

	it('pins from outside the plot with a growing focus request, also for the same bar', () => {
		const first = workbenchReducer(INITIAL_WORKBENCH, { type: 'pin', time: 9 });
		expect(first.focus).toEqual({ time: 9, seq: 1 });
		const again = workbenchReducer(first, { type: 'pin', time: 9 });
		expect(again.focus).toEqual({ time: 9, seq: 2 });
	});

	it('unpins and resets', () => {
		const pinned = workbenchReducer(INITIAL_WORKBENCH, { type: 'pin', time: 9 });
		expect(workbenchReducer(pinned, { type: 'unpin' }).pinned).toBeNull();
		expect(workbenchReducer(INITIAL_WORKBENCH, { type: 'unpin' })).toBe(INITIAL_WORKBENCH);
		expect(workbenchReducer(pinned, { type: 'reset' })).toBe(INITIAL_WORKBENCH);
	});

	it('reads out the hovered bar first, else the pinned bar', () => {
		const pinned = workbenchReducer(INITIAL_WORKBENCH, { type: 'click', time: 5 });
		expect(readoutBar(pinned)).toBe(5);
		expect(readoutBar(workbenchReducer(pinned, { type: 'move', hover: hover(3) }))).toBe(3);
		expect(readoutBar(INITIAL_WORKBENCH)).toBeNull();
	});
});
