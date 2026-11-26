'use client';

import { createContext, use, useState } from 'react';

type OpenStateOptions<Details> = {
	open?: boolean;
	defaultOpen?: boolean;
	onOpenChange?: (open: boolean, details: Details) => void;
};

export function useOpenState<Details>({
	open,
	defaultOpen = false,
	onOpenChange,
}: OpenStateOptions<Details>) {
	const [uncontrolled, setUncontrolled] = useState(defaultOpen);
	const current = open ?? uncontrolled;
	const setOpen = (next: boolean, details: Details) => {
		setUncontrolled(next);
		onOpenChange?.(next, details);
	};
	return [current, setOpen] as const;
}

export const OpenContext = createContext(false);

export function useIsOpen() {
	return use(OpenContext);
}
