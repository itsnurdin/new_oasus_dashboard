// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeskPanel } from '@/components/layout/desk/desk-panel';

/**
 * The right-hand telemetry desk is mounted on every page and reads the global zone (`?zone=`) through `useActiveZone`:
 * it follows the zone on every zone page, and reads Zone 1 on a page without the zone control.
 */
const state = vi.hoisted(() => ({
	pathname: '/set-story',
	rangeArgs: [] as unknown[][],
	get: vi.fn(),
}));

vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/axios/client', () => ({ axiosClient: { get: state.get } }));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: { start: '2026-12-15', end: '2026-12-15' },
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: (...args: unknown[]) => {
		state.rangeArgs.push(args);
		return { charts: [], isPending: false, isError: false };
	},
}));

function renderDesk(search: string) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter searchParams={search}>
				<DeskPanel />
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);
}

const lastZone = () => state.rangeArgs.at(-1)?.[1];

beforeEach(() => {
	state.rangeArgs = [];
	state.get.mockReset();
	state.get.mockResolvedValue({
		data: {
			success: true,
			zones: [
				{ zone: 'Zone 1', count: 10 },
				{ zone: 'Zone 2', count: 5 },
			],
		},
	});
});
afterEach(cleanup);

describe('DeskPanel zone', () => {
	it.each(['/set-story', '/set-story/winners', '/tsp-log', '/chart', '/single-story/peth'])(
		'follows ?zone= on %s',
		async (pathname) => {
			state.pathname = pathname;
			renderDesk('?zone=Zone%202');
			await waitFor(() => expect(lastZone()).toBe('Zone 2'));
		},
	);

	it.each(['/set-story', '/tsp-log', '/chart', '/single-story/peth'])(
		'reads Zone 1 on %s when the URL has no zone (not the first listed zone)',
		async (pathname) => {
			state.pathname = pathname;
			state.get.mockResolvedValue({
				data: { success: true, zones: [{ zone: 'Zone 2', count: 5 }] },
			});
			renderDesk('');
			await waitFor(() => expect(lastZone()).toBe('Zone 1'));
		},
	);

	it('waits for the zone list: no zone is asked before it answers', () => {
		state.pathname = '/set-story';
		renderDesk('?zone=Zone%202');
		expect(state.rangeArgs.length).toBeGreaterThan(0);
		expect(state.rangeArgs[0][1]).toBeUndefined();
	});

	it.each(['/setting', '/status', '/crypto-test'])(
		'stays Zone 1 on %s, a page without the zone control, although the URL names Zone 2',
		(pathname) => {
			state.pathname = pathname;
			renderDesk('?zone=Zone%202');
			expect(state.rangeArgs.length).toBeGreaterThan(0);
			for (const args of state.rangeArgs) expect(args[1]).toBe('Zone 1');
			expect(state.get).not.toHaveBeenCalled();
		},
	);

	it('reads a hand-typed zone verbatim (an honest empty desk, never Zone 1)', async () => {
		state.pathname = '/set-story';
		renderDesk('?zone=Zone%209');
		await waitFor(() => expect(lastZone()).toBe('Zone 9'));
	});
});
