import { environmentManager, QueryCache, QueryClient } from '@tanstack/react-query';
import { cache } from 'react';
import { toast } from 'sonner';
import { toProblemError } from '@/lib/api/problem';
import { queryDefaults } from './defaults';

declare module '@tanstack/react-query' {
	interface Register {
		queryMeta: {
			/** Set when the page renders its own error state and a toast would be noise. */
			skipGlobalErrorToast?: boolean;
		};
	}
}

/** Global error toast for failed background refetches (the first load shows the route error state). */
export function makeQueryClient(): QueryClient {
	return new QueryClient({
		queryCache: new QueryCache({
			onError: (error, query) => {
				if (query.meta?.skipGlobalErrorToast) return;
				if (query.state.data === undefined) return;
				const problem = toProblemError(error);
				toast.error(problem.title, { description: problem.detail || undefined });
			},
		}),
		defaultOptions: queryDefaults,
	});
}

export const getQueryClient = cache(makeQueryClient);

let browserQueryClient: QueryClient | undefined;

export function getBrowserQueryClient(): QueryClient {
	if (environmentManager.isServer()) return makeQueryClient();
	browserQueryClient ??= makeQueryClient();
	return browserQueryClient;
}
