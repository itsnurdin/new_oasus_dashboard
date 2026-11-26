'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import type { ReactNode } from 'react';
import { getBrowserQueryClient } from '@/lib/query/get-client';

export function QueryProvider({ children, devtools }: { children: ReactNode; devtools: boolean }) {
	const queryClient = getBrowserQueryClient();

	return (
		<QueryClientProvider client={queryClient}>
			{children}
			{devtools ? <ReactQueryDevtools initialIsOpen={false} /> : null}
		</QueryClientProvider>
	);
}
