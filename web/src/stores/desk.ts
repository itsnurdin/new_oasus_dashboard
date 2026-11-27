import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * TelemetryDesk panel state, persisted in the browser (key `oasus-desk`). `skipHydration` keeps
 * the server render and the first client render identical; `DeskHydrator` rehydrates after mount.
 */
interface DeskState {
	open: boolean;
	toggle: () => void;
	hide: () => void;
	show: () => void;
}

export const DESK_STORAGE_KEY = 'oasus-desk';

export const useDeskStore = create<DeskState>()(
	persist(
		(set) => ({
			open: true,
			toggle: () => set((state) => ({ open: !state.open })),
			hide: () => set({ open: false }),
			show: () => set({ open: true }),
		}),
		{
			name: DESK_STORAGE_KEY,
			skipHydration: true,
			partialize: (state) => ({ open: state.open }),
			// Storage can be missing or throw (private window); the store then stays in memory.
			storage: createJSONStorage(() => window.localStorage),
		},
	),
);
