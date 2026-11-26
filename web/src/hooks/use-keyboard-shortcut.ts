'use client';

import { useEffect, useEffectEvent } from 'react';

type Modifiers = {
	mod?: boolean;
	shift?: boolean;
	alt?: boolean;
};

export function useKeyboardShortcut(
	key: string,
	handler: (event: KeyboardEvent) => void,
	options: Modifiers = {},
): void {
	const { mod = false, shift = false, alt = false } = options;

	const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
		if (event.key !== key) return;
		if (mod && !(event.metaKey || event.ctrlKey)) return;
		if (shift && !event.shiftKey) return;
		if (alt && !event.altKey) return;
		handler(event);
	});

	useEffect(() => {
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, []);
}
