// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveZone } from '@/hooks/use-active-zone';

/**
 * D-a / D-b / D-c: the URL param `zone` is the one global zone. Absent = Zone 1 (never the first listed zone); choosing
 * the default removes the param; a hand-typed zone stays verbatim; the options come from /sst/zones; a hidden page
 * always reads the default.
 */
const state = vi.hoisted(() => ({ pathname: '/set-story', get: vi.fn() }));
vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/axios/client', () => ({ axiosClient: { get: state.get } }));

const ZONES = [
	{ zone: 'Zone 10', count: 3 },
	{ zone: 'Zone 2', count: 1824 },
	{ zone: 'Zone 1', count: 31000 },
	{ zone: '', count: 12 },
];

function setup(search: string) {
	const updates: Parameters<OnUrlUpdateFunction>[0][] = [];
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const wrapper = ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter searchParams={search} onUrlUpdate={(event) => updates.push(event)}>
				{children}
			</NuqsTestingAdapter>
		</QueryClientProvider>
	);
	return { ...renderHook(() => useActiveZone(), { wrapper }), updates };
}

beforeEach(() => {
	state.pathname = '/set-story';
	state.get.mockReset();
	state.get.mockResolvedValue({ data: { success: true, zones: ZONES } });
});
afterEach(cleanup);

describe('useActiveZone on a zone page', () => {
	it('absent zone is Zone 1 (the default, not the first option) and the zone settles once the list is loaded', async () => {
		const { result } = setup('');
		expect(result.current.scope).toBe('select');
		expect(result.current.value).toBe('Zone 1');
		await waitFor(() => expect(result.current.zone).toBe('Zone 1'));
		expect(result.current.isDefault).toBe(true);
		expect(result.current.spec?.configured).toBe(true);
		expect(result.current.options.map((option) => option.zone)).toEqual([
			'Zone 1',
			'Zone 2',
			'Zone 10',
		]);
		expect(result.current.options[1]).toEqual({ zone: 'Zone 2', count: 1824 });
		expect(state.get).toHaveBeenCalledWith('/sst/zones');
	});

	it('the zone is undefined until the list answers, the value is already the URL one', async () => {
		let release: (value: unknown) => void = () => undefined;
		state.get.mockReturnValue(new Promise((resolve) => (release = resolve)));
		const { result } = setup('?zone=Zone%202');
		expect(result.current.value).toBe('Zone 2');
		expect(result.current.zone).toBeUndefined();
		expect(result.current.spec).toBeUndefined();
		expect(result.current.options).toEqual([]);
		await act(async () => release({ data: { success: true, zones: ZONES } }));
		await waitFor(() => expect(result.current.zone).toBe('Zone 2'));
		expect(result.current.isDefault).toBe(false);
		expect(result.current.spec).toMatchObject({ name: 'Zone 2', configured: true });
	});

	it('keeps a hand-typed zone verbatim and flags it as not in the data', async () => {
		const { result } = setup('?zone=Zone%209');
		await waitFor(() => expect(result.current.zone).toBe('Zone 9'));
		expect(result.current.isUnknown).toBe(true);
		expect(result.current.spec).toMatchObject({ name: 'Zone 9', configured: false });
		expect(result.current.isDefault).toBe(false);
	});

	it('does not trim or case-fold the URL zone', async () => {
		const { result } = setup('?zone=zone%202');
		await waitFor(() => expect(result.current.zone).toBe('zone 2'));
		expect(result.current.spec?.configured).toBe(false);
	});

	it('an empty ?zone= is the default', async () => {
		const { result } = setup('?zone=');
		await waitFor(() => expect(result.current.zone).toBe('Zone 1'));
		expect(result.current.isDefault).toBe(true);
	});

	it('the default zone is never unknown, also with an empty or foreign zone list', async () => {
		state.get.mockResolvedValue({ data: { success: true, zones: [] } });
		const empty = setup('');
		await waitFor(() => expect(empty.result.current.zone).toBe('Zone 1'));
		expect(empty.result.current.isUnknown).toBe(false);
		cleanup();
		state.get.mockResolvedValue({
			data: { success: true, zones: [{ zone: 'Zone 2', count: 1 }] },
		});
		const foreign = setup('');
		await waitFor(() => expect(foreign.result.current.zone).toBe('Zone 1'));
		expect(foreign.result.current.isUnknown).toBe(false);
	});

	it('a configured zone that the data does not list is still not "unknown" by name, but flagged by the list', async () => {
		state.get.mockResolvedValue({
			data: { success: true, zones: [{ zone: 'Zone 1', count: 5 }] },
		});
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.zone).toBe('Zone 2'));
		expect(result.current.isUnknown).toBe(true);
		expect(result.current.spec?.configured).toBe(true);
	});

	it('resolves the URL zone when the list fails, so the data pages still work', async () => {
		state.get.mockRejectedValue(new Error('down'));
		const { result } = setup('?zone=Zone%202');
		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.zone).toBe('Zone 2');
		expect(result.current.options).toEqual([]);
	});

	it('setZone writes the zone verbatim with replace + shallow and REMOVES the param for the default', async () => {
		const { result, updates } = setup('?start=2026-09-08&end=2026-09-08');
		await waitFor(() => expect(result.current.zone).toBe('Zone 1'));
		act(() => result.current.setZone('Zone 2'));
		await waitFor(() => expect(updates.length).toBe(1));
		expect(updates[0].searchParams.get('zone')).toBe('Zone 2');
		expect(updates[0].options).toMatchObject({ history: 'replace', shallow: true });
		expect(updates[0].searchParams.get('start')).toBe('2026-09-08');
		await waitFor(() => expect(result.current.value).toBe('Zone 2'));
		act(() => result.current.setZone('Zone 1'));
		await waitFor(() => expect(updates.length).toBe(2));
		expect(updates[1].searchParams.has('zone')).toBe(false);
		expect(updates[1].searchParams.get('end')).toBe('2026-09-08');
	});

	it('works on Set Story Winners, Single Story, TSP Log, Chart and the legacy Pipeline path', async () => {
		for (const pathname of [
			'/set-story/winners',
			'/single-story/peth',
			'/tsp-log',
			'/chart',
			'/pipeline',
		]) {
			state.pathname = pathname;
			const { result, unmount } = setup('?zone=Zone%202');
			expect(result.current.scope).toBe('select');
			await waitFor(() => expect(result.current.zone).toBe('Zone 2'));
			unmount();
		}
	});
});

describe('useActiveZone on a hidden page', () => {
	it.each(['/setting', '/crypto-test', '/status'])(
		'%s reads the default at once, ignores the URL zone and never requests the zone list',
		(pathname) => {
			state.pathname = pathname;
			const { result } = setup('?zone=Zone%202');
			expect(result.current.scope).toBe('hidden');
			expect(result.current.zone).toBe('Zone 1');
			expect(result.current.value).toBe('Zone 1');
			expect(result.current.isDefault).toBe(true);
			expect(result.current.options).toEqual([]);
			expect(state.get).not.toHaveBeenCalled();
		},
	);
});
