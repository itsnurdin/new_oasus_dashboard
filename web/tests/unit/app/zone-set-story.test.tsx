// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetStoryClient } from '@/app/(dashboard)/set-story/client';
import type { SstLiveDay, SstLiveStatus } from '@/types/sst';

/**
 * Set Story follows the ONE global zone (`?zone=`, top-bar dropdown): it passes the ACTIVE zone to the zone maths, the
 * headings and the day blocks. Zone 2 and Zone 3 show their own window note and the live days of their own zone (ZoneSpec.liveServed),
 * an unconfigured zone says so and an unknown zone shows an honest empty state. No per-page zone tabs.
 */
const DAY = '2026-12-15';
const state = vi.hoisted(() => ({
	zones: [] as { zone: string; count: number }[],
	range: { start: '2026-12-15', end: '2026-12-15' } as { start: string; end: string } | undefined,
	live: undefined as unknown,
	dayProps: [] as Record<string, unknown>[],
	stripDays: [] as unknown[],
	liveArgs: [] as unknown[][],
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/set-story',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: state.range,
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({
		data: state.zones,
		isError: false,
		isSuccess: true,
		isPending: false,
		refetch: () => undefined,
	}),
}));
vi.mock('@/services/sst/get-sst-live-status', () => ({
	useSstLiveStatus: (...args: unknown[]) => {
		state.liveArgs.push(args);
		return { data: args[0] === false ? undefined : state.live };
	},
}));
vi.mock('@/app/(dashboard)/set-story/_components/set-story-day', () => ({
	SetStoryDay: (props: Record<string, unknown>) => {
		state.dayProps.push(props);
		return <section data-slot="stub-day" data-zone={String(props.zone)} />;
	},
}));
vi.mock('@/app/(dashboard)/set-story/_components/live-page-strip', () => ({
	LivePageStrip: ({ days }: { days: readonly unknown[] }) => {
		state.stripDays.push(days);
		return days.length > 0 ? <div data-slot="stub-strip" /> : null;
	},
}));

const liveDay: SstLiveDay = {
	tradingDay: DAY,
	runStatus: 'loading',
	isFinal: false,
	rowsServed: 1,
	rowsProvisional: 1,
	rowsWithdrawn: 0,
	lastCycleAtEt: '2026-12-14T21:05:31-05:00',
	lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
	coverageComplete: null,
	coverage: [],
	dataAgeSeconds: 29,
	outcome: 'ok',
	charts: [],
	alerts: [],
};
const liveStatus = { servingEnabled: true, days: [liveDay] } as unknown as SstLiveStatus;

const BOTH = [
	{ zone: 'Zone 1', count: 1160 },
	{ zone: 'Zone 2', count: 42 },
];

function renderPage(search: string) {
	return render(
		<NuqsTestingAdapter searchParams={search}>
			<SetStoryClient />
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.zones = BOTH;
	state.range = { start: DAY, end: DAY };
	state.live = liveStatus;
	state.dayProps = [];
	state.stripDays = [];
	state.liveArgs = [];
});
afterEach(cleanup);

describe('Set Story, Zone 1 (default)', () => {
	it('keeps the Zone 1 heading, the live day and the live strip', () => {
		renderPage('');
		const head = screen.getByRole('heading', { level: 1 });
		expect(head.parentElement?.textContent).toContain('trading day starts 17:00 ET');
		expect(head.parentElement?.textContent).toContain('Zone 1');
		expect(state.dayProps.at(-1)).toMatchObject({ zone: 'Zone 1' });
		expect(state.dayProps.at(-1)?.live).toMatchObject({ tradingDay: DAY });
		expect(state.stripDays.at(-1)).toHaveLength(1);
	});
});

describe('Set Story, Zone 2', () => {
	it('names the Zone 2 window and the Zone 2 ranges in the visible zone note', () => {
		renderPage('?zone=Zone%202');
		const note = document.querySelector('[data-slot="zone-context-note"]');
		const text = note?.textContent ?? '';
		// D-56: the Zone 2 day ends at 23:00, not 17:00.
		expect(text).toContain('Zone 2 window 23:00 -> 07:00 -> 23:00 ET');
		expect(text).toContain(
			'Prezone 23:00-06:59, Postzone 07:00-22:59 (real execute 07:00-17:00, extra time 17:01-22:59)',
		);
		const head = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		expect(head).not.toContain('starts 17:00');
		expect(head).toContain('Zone 2');
		expect(`${head}${text}`).not.toMatch(/utc/i);
	});

	it('reads the live status of Zone 2 and gives the day block its live day and its polling set', () => {
		renderPage('?zone=Zone%202');
		const props = state.dayProps.at(-1);
		expect(props).toMatchObject({ zone: 'Zone 2' });
		expect(props?.live).toMatchObject({ tradingDay: DAY });
		expect(Array.from(props?.openLiveDays as Set<string>)).toEqual([DAY]);
		expect(state.stripDays.at(-1)).toHaveLength(1);
		expect(state.liveArgs.every((args) => args[0] === true && args[1] === 'Zone 2')).toBe(true);
	});

	it('Zone 3: names its three phases and the day by its single date (D-56)', () => {
		renderPage('?zone=Zone%203');
		const text = document.querySelector('[data-slot="zone-context-note"]')?.textContent ?? '';
		expect(text).toContain('Zone 3 window 05:00 -> 13:00 -> 05:00 ET');
		expect(text).toContain('real execute 13:00-23:00, extra time 23:01-04:59');
		const head = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		expect(head).toContain('15 Dec · times are ET · Zone 3');
		expect(head).not.toContain('14-15 Dec');
		expect(state.dayProps.at(-1)?.live).toMatchObject({ tradingDay: DAY });
		expect(state.liveArgs.at(-1)).toEqual([true, 'Zone 3']);
	});

	it('renders no per-page zone tabs: the zone lives in the global dropdown', () => {
		renderPage('');
		expect(screen.queryAllByRole('tab')).toHaveLength(0);
		expect(document.querySelector('[data-slot="zone-context-note"]')).toBeNull();
	});

	it('a stale ?zone=Zone 2 with no Zone 2 rows still renders the day block (empty state, never an error)', () => {
		state.zones = [{ zone: 'Zone 1', count: 1160 }];
		renderPage('?zone=Zone%202');
		expect(document.querySelector('[data-slot="stub-day"]')?.getAttribute('data-zone')).toBe(
			'Zone 2',
		);
	});
});

describe('Set Story, a zone the registry does not configure (Zone 4..8)', () => {
	it('shows the visible "window for this zone is not configured" notice and still renders the data', () => {
		state.zones = [...BOTH, { zone: 'Zone 4', count: 9 }];
		renderPage('?zone=Zone%204');
		const note = document.querySelector('[data-slot="zone-context-note"]');
		expect(note?.getAttribute('data-zone-configured')).toBe('false');
		expect(note?.textContent).toContain('window for this zone is not configured');
		const props = state.dayProps.at(-1);
		expect(props).toMatchObject({ zone: 'Zone 4' });
		expect(props?.live).toBeUndefined();
		expect(props?.openLiveDays).toBeUndefined();
		expect(state.stripDays.at(-1)).toEqual([]);
		expect(state.liveArgs.every((args) => args[0] === false)).toBe(true);
	});

	it('never borrows the Zone 1 window text in the heading', () => {
		renderPage('?zone=Zone%204');
		const head = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		expect(head).not.toContain('starts 17:00');
		expect(head).toContain('Zone 4');
	});
});

describe('Set Story, a hand-typed zone that holds no data', () => {
	it('keeps the zone verbatim and names it in an honest empty state (never Zone 1)', () => {
		state.range = undefined;
		renderPage('?zone=Zone%209');
		const empty = screen.getByText('No trading days for Zone 9');
		expect(empty).toBeTruthy();
		expect(document.body.textContent).toContain('The sst table holds no rows for Zone 9.');
		expect(document.querySelector('[data-slot="stub-day"]')).toBeNull();
	});

	it('the head line without a range names the zone window, Zone 1 keeps 17:00 ET', () => {
		state.range = undefined;
		renderPage('?zone=Zone%202');
		const zone2 = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		// D-56: the Zone 2 day ends at 23:00, not 17:00.
		expect(zone2).toContain('Zone 2 window 23:00 -> 07:00 -> 23:00 ET');
		expect(zone2).not.toContain('Trading day starts 17:00 ET');
		cleanup();
		renderPage('');
		const zone1 = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		expect(zone1).toContain('Trading day starts 17:00 ET');
	});

	it('Zone 1 keeps its original empty state text', () => {
		state.range = undefined;
		renderPage('');
		expect(screen.getByText('No trading days')).toBeTruthy();
		expect(document.body.textContent).toContain('The sst table holds no rows yet.');
	});

	it('does not fall back to Zone 1 when the zone is not in the list', () => {
		renderPage('?zone=Zone%209');
		expect(state.dayProps.at(-1)).toMatchObject({ zone: 'Zone 9' });
	});
});

describe('Set Story URL state', () => {
	it('shares the global zone parser (verbatim string, absent = null = Zone 1)', async () => {
		const { setStorySearchParams, loadSetStorySearchParams } = await import(
			'@/app/(dashboard)/set-story/search-params'
		);
		const { zoneSearchParams } = await import('@/lib/nuqs/zone-params');
		expect(setStorySearchParams.zone).toBe(zoneSearchParams.zone);
		expect((await loadSetStorySearchParams({})).zone).toBeNull();
		expect((await loadSetStorySearchParams({ zone: ' Zone 9 ' })).zone).toBe(' Zone 9 ');
	});
});
