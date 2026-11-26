/** Query keys of the system service (no 'use client', so server pages can import them). */
export const systemQueryKeys = {
	all: ['system'] as const,
	upstream: () => [...systemQueryKeys.all, 'upstream'] as const,
};
