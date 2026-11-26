import { create } from 'zustand';
import type { ChartId } from '@/config/charts';

/**
 * Pipeline scroll memory: one vertical offset per chart tab for the current query (date range),
 * so switching tabs and back restores the position. `scope` is the query identity; a new scope
 * (new date range) starts from the top. In memory only, never persisted.
 */
interface PipelineScrollState {
	scope: string;
	offsets: Readonly<Partial<Record<ChartId, number>>>;
	remember: (scope: string, chart: ChartId, offset: number) => void;
	offsetOf: (scope: string, chart: ChartId) => number;
}

export const usePipelineScroll = create<PipelineScrollState>((set, get) => ({
	scope: '',
	offsets: {},
	remember: (scope, chart, offset) =>
		set((state) => ({
			scope,
			offsets:
				state.scope === scope ? { ...state.offsets, [chart]: offset } : { [chart]: offset },
		})),
	offsetOf: (scope, chart) => {
		const state = get();
		return state.scope === scope ? (state.offsets[chart] ?? 0) : 0;
	},
}));
