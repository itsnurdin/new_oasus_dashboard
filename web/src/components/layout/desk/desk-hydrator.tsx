'use client';

import { useEffect } from 'react';
import { useDeskStore } from '@/stores/desk';

/** Restores the persisted desk state after mount (keeps server and first client render equal). */
export function DeskHydrator() {
	useEffect(() => {
		void useDeskStore.persist.rehydrate();
	}, []);
	return null;
}
