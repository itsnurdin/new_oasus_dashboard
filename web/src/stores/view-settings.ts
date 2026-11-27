import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * View preferences of the Setting page, persisted in the browser (key `oasus-view-settings`).
 * `skipHydration` keeps the server render and the first client render identical; a page that reads
 * these values calls `useViewSettings.persist.rehydrate()` after mount.
 */
export type Density = 'comfortable' | 'compact';
export type DefaultMode = 'chart' | 'merge';
export type DefaultLayout = 'table' | 'cards';

export interface ViewSettingsValues {
	readonly density: Density;
	/** Open every chart group by default (and again when the date range changes). */
	readonly autoExpand: boolean;
	readonly defaultMode: DefaultMode;
	readonly defaultLayout: DefaultLayout;
}

interface ViewSettingsState extends ViewSettingsValues {
	set: (patch: Partial<ViewSettingsValues>) => void;
}

export const VIEW_SETTINGS_DEFAULTS: ViewSettingsValues = {
	density: 'comfortable',
	autoExpand: true,
	defaultMode: 'chart',
	defaultLayout: 'table',
};

export const VIEW_SETTINGS_STORAGE_KEY = 'oasus-view-settings';

export const useViewSettings = create<ViewSettingsState>()(
	persist(
		(set) => ({
			...VIEW_SETTINGS_DEFAULTS,
			set: (patch) => set(patch),
		}),
		{
			name: VIEW_SETTINGS_STORAGE_KEY,
			skipHydration: true,
			partialize: (state) => ({
				density: state.density,
				autoExpand: state.autoExpand,
				defaultMode: state.defaultMode,
				defaultLayout: state.defaultLayout,
			}),
			// Storage can be missing or throw (private window); the store then stays in memory.
			storage: createJSONStorage(() => window.localStorage),
		},
	),
);
