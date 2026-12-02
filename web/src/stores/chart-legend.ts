import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Chart legend panel state, persisted in the browser (key `oasus-chart-legend`), hidden by default
 * (user 2026-12-02): it hides like the TelemetryDesk (X in the panel, toggle in the chart toolbar).
 * `skipHydration` keeps the server render and the first client render identical; the legend
 * rehydrates after mount.
 */
interface ChartLegendState {
	open: boolean;
	toggle: () => void;
	hide: () => void;
	show: () => void;
}

export const CHART_LEGEND_STORAGE_KEY = 'oasus-chart-legend';

export const useChartLegendStore = create<ChartLegendState>()(
	persist(
		(set) => ({
			open: false,
			toggle: () => set((state) => ({ open: !state.open })),
			hide: () => set({ open: false }),
			show: () => set({ open: true }),
		}),
		{
			name: CHART_LEGEND_STORAGE_KEY,
			skipHydration: true,
			partialize: (state) => ({ open: state.open }),
			// Storage can be missing or throw (private window); the store then stays in memory.
			storage: createJSONStorage(() => window.localStorage),
		},
	),
);
