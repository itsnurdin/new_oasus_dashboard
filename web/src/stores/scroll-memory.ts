import { create } from 'zustand';

/**
 * Per-view scroll memory (e.g. one offset per Pipeline chart tab), so switching tabs and back
 * restores the position. In memory only; never persisted.
 */
interface ScrollMemoryState {
	offsets: Readonly<Record<string, number>>;
	remember: (key: string, offset: number) => void;
	forget: (key: string) => void;
}

export const useScrollMemory = create<ScrollMemoryState>((set) => ({
	offsets: {},
	remember: (key, offset) => set((state) => ({ offsets: { ...state.offsets, [key]: offset } })),
	forget: (key) =>
		set((state) => {
			const { [key]: _removed, ...rest } = state.offsets;
			return { offsets: rest };
		}),
}));
