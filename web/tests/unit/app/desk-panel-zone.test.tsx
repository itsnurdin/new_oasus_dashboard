// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeskPanel } from '@/components/layout/desk/desk-panel';

/**
 * The right-hand telemetry desk is mounted on every page and reads `?zone=` from the URL. Only Set Story honours it;
 * Single Story, TSP Log, Chart and the rest stay Zone 1, so a Zone 2 URL never feeds Zone 2 summaries to their desk.
 */
const state = vi.hoisted(() => ({
	pathname: '/set-story',
	rangeArgs: [] as unknown[][],
}));

vi.mock('next/navigation', () => ({
	usePathname: () => state.pathname,
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: { start: '2026-12-15', end: '2026-12-15' },
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({
		data: [
			{ zone: 'Zone 1', count: 10 },
			{ zone: 'Zone 2', count: 5 },
		],
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: (...args: unknown[]) => {
		state.rangeArgs.push(args);
		return { charts: [], isPending: false, isError: false };
	},
}));

function renderDesk(search: string) {
	return render(
		<NuqsTestingAdapter searchParams={search}>
			<DeskPanel />
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.rangeArgs = [];
});
afterEach(cleanup);

describe('DeskPanel zone', () => {
	it('follows ?zone= on Set Story', () => {
		state.pathname = '/set-story';
		renderDesk('?zone=Zone%202');
		expect(state.rangeArgs.at(-1)?.[1]).toBe('Zone 2');
	});

	it('follows ?zone= on a Set Story sub-page', () => {
		state.pathname = '/set-story/winners';
		renderDesk('?zone=Zone%202');
		expect(state.rangeArgs.at(-1)?.[1]).toBe('Zone 2');
	});

	it.each(['/tsp-log', '/chart', '/single-story/peth', '/setting'])(
		'stays Zone 1 on %s although the URL names Zone 2',
		(pathname) => {
			state.pathname = pathname;
			renderDesk('?zone=Zone%202');
			expect(state.rangeArgs.length).toBeGreaterThan(0);
			for (const args of state.rangeArgs) expect(args[1]).toBe('Zone 1');
		},
	);
});
