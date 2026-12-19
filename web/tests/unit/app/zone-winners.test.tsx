// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WinnersClient } from '@/app/(dashboard)/set-story/winners/client';

/**
 * The legacy Winners view follows the ONE global zone (`?zone=`): Zone 1 keeps its request (`zone: 'Zone 1'`), another zone
 * is sent verbatim, the date list follows the zone, and an empty answer names zone + day.
 */
const state = vi.hoisted(() => ({
	zones: [] as { zone: string; count: number }[],
	datesArgs: [] as unknown[],
	winnersArgs: [] as unknown[],
	dates: {
		data: [{ day: '2026-09-08', label: '7-8 Sep', count: 3 }] as unknown[] | undefined,
		isPending: false,
		isSuccess: true,
		isError: false,
		error: undefined as unknown,
	},
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/set-story/winners',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({
		data: state.zones,
		isError: false,
		isSuccess: true,
		isPending: false,
		refetch: () => undefined,
	}),
}));
vi.mock('@/services/sst/get-sst-dates', () => ({
	useSstDates: (args: unknown) => {
		state.datesArgs.push(args);
		return { ...state.dates, refetch: () => undefined };
	},
}));
vi.mock('@/services/sst/get-sst-winners', () => ({
	useSstWinners: (params: unknown) => {
		state.winnersArgs.push(params);
		return {
			isError: false,
			isSuccess: params !== undefined,
			data: { data: [] },
			refetch: () => undefined,
		};
	},
}));

function renderPage(search: string) {
	return render(
		<NuqsTestingAdapter searchParams={search}>
			<WinnersClient />
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.zones = [
		{ zone: 'Zone 1', count: 10 },
		{ zone: 'Zone 2', count: 5 },
	];
	state.datesArgs = [];
	state.winnersArgs = [];
	state.dates = {
		data: [{ day: '2026-09-08', label: '7-8 Sep', count: 3 }],
		isPending: false,
		isSuccess: true,
		isError: false,
		error: undefined,
	};
});
afterEach(cleanup);

describe('Winners follows the global zone', () => {
	it('Zone 1 (no param) requests Zone 1 exactly as before', () => {
		renderPage('?day=2026-09-08');
		expect(state.winnersArgs.at(-1)).toEqual({ day: '2026-09-08', zone: 'Zone 1' });
		expect(state.datesArgs.at(-1)).toMatchObject({ zone: 'Zone 1' });
	});

	it('a non-default zone is sent verbatim and the empty state names zone + day', () => {
		renderPage('?day=2026-09-08&zone=Zone%209');
		expect(state.winnersArgs.at(-1)).toEqual({ day: '2026-09-08', zone: 'Zone 9' });
		expect(screen.getByText(/No winners for/)).toBeTruthy();
		expect(document.body.textContent).toContain('2026-09-08 · Zone 9');
		expect(state.datesArgs.at(-1)).toMatchObject({ zone: 'Zone 9' });
	});

	it('shows the visible zone note for a non-default zone and none for Zone 1', () => {
		renderPage('?day=2026-09-08&zone=Zone%202');
		expect(document.querySelector('[data-slot="zone-context-note"]')).not.toBeNull();
		cleanup();
		renderPage('?day=2026-09-08');
		expect(document.querySelector('[data-slot="zone-context-note"]')).toBeNull();
	});

	it('a zone without trading days and no ?day names the zone in an empty state, not a skeleton', () => {
		state.dates = { ...state.dates, data: [], isSuccess: true };
		renderPage('?zone=Zone%205');
		expect(screen.getByText('No trading days for Zone 5')).toBeTruthy();
		expect(document.body.textContent).toContain('The sst table holds no rows for Zone 5.');
		expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('keeps the skeleton only while the dates are pending', () => {
		state.dates = { ...state.dates, data: undefined, isPending: true, isSuccess: false };
		renderPage('?zone=Zone%205');
		expect(screen.queryByText(/No trading days for/)).toBeNull();
		expect(
			document.querySelector('[data-slot="chart-cards-skeleton"], [data-slot="skeleton"]'),
		).not.toBeNull();
	});

	it('surfaces a dates error through the error state', () => {
		state.dates = {
			...state.dates,
			data: undefined,
			isPending: false,
			isSuccess: false,
			isError: true,
			error: new Error('boom'),
		};
		renderPage('?zone=Zone%205');
		expect(screen.queryByText(/No trading days for/)).toBeNull();
		expect(screen.getByRole('button', { name: /retry|try again/i })).toBeTruthy();
	});
});
