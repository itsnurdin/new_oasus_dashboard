import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ChartId } from '@/config/charts';
import {
	isHexColor,
	NO_PAIR_COLORS,
	sanitizeViewSettings,
	VIEW_SETTINGS_DEFAULTS,
	type ViewSettingsValues,
} from '@/lib/view-settings-schema';

export type {
	DefaultLayout,
	DefaultMode,
	Density,
	ViewSettingsValues,
} from '@/lib/view-settings-schema';
export { VIEW_SETTINGS_DEFAULTS };

/**
 * View preferences of the Setting page, persisted in the browser (key `oasus-view-settings`).
 * `skipHydration` keeps the server render and the first client render identical; the shell
 * (`ViewSettingsHydrator`) rehydrates after mount. Stored JSON is validated field by field on
 * rehydrate (`merge`), so a hand-edited or old value can never break the page.
 */
interface ViewSettingsState extends ViewSettingsValues {
	set: (patch: Partial<Omit<ViewSettingsValues, 'pairColors'>>) => void;
	/** Ignored unless `hex` is `#rrggbb`. */
	setPairColor: (chart: ChartId, hex: string) => void;
	resetPairColors: () => void;
	/** Back to the defaults (pair colours included). */
	reset: () => void;
}

export const VIEW_SETTINGS_STORAGE_KEY = 'oasus-view-settings';
export const VIEW_SETTINGS_VERSION = 1;

function valuesOf(state: ViewSettingsValues): ViewSettingsValues {
	return {
		density: state.density,
		autoExpand: state.autoExpand,
		greyNotInPrezone: state.greyNotInPrezone,
		defaultMode: state.defaultMode,
		defaultLayout: state.defaultLayout,
		pairColors: state.pairColors,
	};
}

export const useViewSettings = create<ViewSettingsState>()(
	persist<ViewSettingsState, [], [], ViewSettingsValues>(
		(set) => ({
			...VIEW_SETTINGS_DEFAULTS,
			set: (patch) => set((state) => sanitizeViewSettings({ ...valuesOf(state), ...patch })),
			setPairColor: (chart, hex) => {
				if (!isHexColor(hex)) return;
				set((state) => ({
					pairColors: { ...state.pairColors, [chart]: hex.toLowerCase() },
				}));
			},
			resetPairColors: () => set({ pairColors: NO_PAIR_COLORS }),
			reset: () => set(VIEW_SETTINGS_DEFAULTS),
		}),
		{
			name: VIEW_SETTINGS_STORAGE_KEY,
			version: VIEW_SETTINGS_VERSION,
			skipHydration: true,
			partialize: valuesOf,
			merge: (persisted, current) => ({ ...current, ...sanitizeViewSettings(persisted) }),
			// Storage can be missing or throw (private window); the store then stays in memory.
			storage: createJSONStorage(() => window.localStorage),
		},
	),
);
