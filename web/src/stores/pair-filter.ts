import { create } from 'zustand';
import { CHART_IDS, type ChartId } from '@/config/charts';

/**
 * Shared pair visibility. The legend chips and the TelemetryDesk pair cards read and write this
 * one store, so they always mirror each other. In memory only: a reload shows all six charts.
 */
export function hiddenAfterToggle(hidden: readonly ChartId[], id: ChartId): readonly ChartId[] {
	return hidden.includes(id) ? hidden.filter((entry) => entry !== id) : [...hidden, id];
}

export function visibleCount(hidden: readonly ChartId[]): number {
	return CHART_IDS.filter((id) => !hidden.includes(id)).length;
}

export function isChartVisible(hidden: readonly ChartId[], id: ChartId): boolean {
	return !hidden.includes(id);
}

interface PairFilterState {
	hidden: readonly ChartId[];
	toggle: (id: ChartId) => void;
	showAll: () => void;
}

export const usePairFilter = create<PairFilterState>((set) => ({
	hidden: [],
	toggle: (id) => set((state) => ({ hidden: hiddenAfterToggle(state.hidden, id) })),
	showAll: () => set({ hidden: [] }),
}));
