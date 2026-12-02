/**
 * Hover and pin state of the Chart workbench (D28). The crosshair moves the hovered bar (hover
 * card, OHLCV readout); a click on a bar pins it (docked inspector). A pin from outside the plot
 * (marker table row, Prev / Next, `[` `]`, jump to a TpPdL origin) also asks the chart to bring the
 * bar into view: `focus.seq` grows on every such request, so the same bar can be focused twice. A
 * click off any bar keeps the pin; Escape, the inspector's close button and `reset` (new chart,
 * candle size or data set) drop it.
 */
export interface BarHover {
	/** Bar open (chart seconds). */
	readonly time: number;
	/** Crosshair point inside the figure, px. */
	readonly x: number;
	readonly y: number;
	/** Figure size, px. */
	readonly width: number;
	readonly height: number;
}

export interface WorkbenchState {
	readonly hover: BarHover | null;
	readonly pinned: number | null;
	readonly focus: { readonly time: number; readonly seq: number } | null;
}

export type WorkbenchAction =
	| { readonly type: 'move'; readonly hover: BarHover | null }
	| { readonly type: 'click'; readonly time: number | null }
	| { readonly type: 'pin'; readonly time: number }
	| { readonly type: 'unpin' }
	| { readonly type: 'reset' };

export const INITIAL_WORKBENCH: WorkbenchState = { hover: null, pinned: null, focus: null };

export function workbenchReducer(state: WorkbenchState, action: WorkbenchAction): WorkbenchState {
	switch (action.type) {
		case 'move':
			return state.hover === action.hover ? state : { ...state, hover: action.hover };
		case 'click':
			return action.time === null ? state : { ...state, pinned: action.time };
		case 'pin':
			return {
				...state,
				pinned: action.time,
				focus: { time: action.time, seq: (state.focus?.seq ?? 0) + 1 },
			};
		case 'unpin':
			return state.pinned === null ? state : { ...state, pinned: null };
		case 'reset':
			return INITIAL_WORKBENCH;
	}
}

/** The bar the OHLCV readout shows: the hovered one first, else the pinned one. */
export function readoutBar(state: WorkbenchState): number | null {
	return state.hover?.time ?? state.pinned;
}
