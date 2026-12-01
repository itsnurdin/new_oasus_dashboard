import type { BarOhlc } from './bar-tooltip';

/**
 * Hover and pin state of the bar tooltip (council fix 1, 2026-12-01). The crosshair moves the
 * hovered bar; a click on a bar pins it (the pinned tooltip takes pointer events and scrolls); a
 * click off any bar, Escape, the close button or a click outside unpins. A pinned tooltip ignores
 * the crosshair. `reset` drops both when the chart, the candle size or the data set changes.
 */
export interface BarHover {
	/** Bar open (chart seconds). */
	readonly time: number;
	readonly ohlc: BarOhlc | null;
	/** Crosshair x inside the figure, px. */
	readonly x: number;
	/** Figure width, px. */
	readonly width: number;
}

export interface TooltipState {
	readonly hover: BarHover | null;
	readonly pinned: BarHover | null;
}

export type TooltipAction =
	| { readonly type: 'move'; readonly hover: BarHover | null }
	| { readonly type: 'click'; readonly hover: BarHover | null }
	| { readonly type: 'unpin' }
	| { readonly type: 'reset' };

export const INITIAL_TOOLTIP: TooltipState = { hover: null, pinned: null };

export function tooltipReducer(state: TooltipState, action: TooltipAction): TooltipState {
	switch (action.type) {
		case 'move':
			return { ...state, hover: action.hover };
		case 'click':
			return { hover: action.hover, pinned: action.hover };
		case 'unpin':
			return state.pinned === null ? state : { ...state, pinned: null };
		case 'reset':
			return INITIAL_TOOLTIP;
	}
}

/** The bar the tooltip shows: the pinned one first, else the hovered one. */
export function shownBar(
	state: TooltipState,
): { readonly bar: BarHover; readonly pinned: boolean } | null {
	if (state.pinned) return { bar: state.pinned, pinned: true };
	return state.hover ? { bar: state.hover, pinned: false } : null;
}
