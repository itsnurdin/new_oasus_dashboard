'use client';

import { useEffect } from 'react';
import { applyPairColors } from '@/lib/view-settings-schema';
import { useViewSettings } from '@/stores/view-settings';

/**
 * Restores the persisted view settings after mount (keeps server and first client render equal)
 * and applies the pair colours through CSS variables on every page.
 */
export function ViewSettingsHydrator() {
	const pairColors = useViewSettings((state) => state.pairColors);
	useEffect(() => {
		void useViewSettings.persist.rehydrate();
	}, []);
	useEffect(() => {
		applyPairColors(document.documentElement, pairColors);
	}, [pairColors]);
	return null;
}
