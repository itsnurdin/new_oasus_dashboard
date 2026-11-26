'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

export function useIsHydrated(): boolean {
	return useSyncExternalStore(
		noopSubscribe,
		() => true,
		() => false,
	);
}
