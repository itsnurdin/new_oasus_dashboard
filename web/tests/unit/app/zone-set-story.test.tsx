// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetStoryClient } from '@/app/(dashboard)/set-story/client';
import type { SstLiveDay, SstLiveStatus } from '@/types/sst';

/**
 * Set Story passes the ACTIVE dataset zone to the zone maths, the headings and the day blocks. Zone 2 shows its own
 * window text, has no live strip and no live polling (named default, ZoneSpec.liveServed), and the zone tab stays data
 * driven.
 */
const DAY = '2026-12-15';
const state = vi.hoisted(() => ({
	zones: [] as { zone: string; count: number }[],
	live: undefined as unknown,
	dayProps: [] as Record<string, unknown>[],
	stripDays: [] as unknown[],
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/set-story',
	useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/use-is-hydrated', () => ({ useIsHydrated: () => true }));
vi.mock('@/hooks/use-active-range', () => ({
	useActiveRange: () => ({
		range: { start: DAY, end: DAY },
		bounds: undefined,
		setRange: () => undefined,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-zones', () => ({
	useSstZones: () => ({ data: state.zones, isError: false, refetch: () => undefined }),
}));
vi.mock('@/services/sst/get-sst-live-status', () => ({
	useSstLiveStatus: () => ({ data: state.live }),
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

function renderPage(search: string, onUrlUpdate?: OnUrlUpdateFunction) {
	return render(
		<NuqsTestingAdapter searchParams={search} onUrlUpdate={onUrlUpdate}>
			<SetStoryClient />
		</NuqsTestingAdapter>,
	);
}

beforeEach(() => {
	state.zones = BOTH;
	state.live = liveStatus;
	state.dayProps = [];
	state.stripDays = [];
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
	it('names the Zone 2 window and the Zone 2 ranges in the heading', () => {
		renderPage('?zone=Zone%202');
		const text = screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		expect(text).toContain('Zone 2 window 23:00 -> 07:00 -> 17:00 ET');
		expect(text).toContain('Prezone 23:00-06:59, Postzone 07:00-16:59');
		expect(text).not.toContain('starts 17:00');
		expect(text).not.toMatch(/utc/i);
	});

	it('hands the zone to the day block and gives it no live day, no polling set and no live strip', () => {
		renderPage('?zone=Zone%202');
		const props = state.dayProps.at(-1);
		expect(props).toMatchObject({ zone: 'Zone 2' });
		expect(props?.live).toBeUndefined();
		expect(props?.openLiveDays).toBeUndefined();
		expect(state.stripDays.at(-1)).toEqual([]);
		expect(document.querySelector('[data-slot="stub-strip"]')).toBeNull();
	});

	it('still shows the Zone 2 tab as data (no hard-coded button): without Zone 2 in the data there is one tab', () => {
		state.zones = [{ zone: 'Zone 1', count: 1160 }];
		renderPage('');
		expect(screen.getAllByRole('tab')).toHaveLength(1);
		cleanup();
		state.zones = BOTH;
		renderPage('');
		expect(screen.getAllByRole('tab')).toHaveLength(2);
	});

	it('a click on the Zone 2 tab sets ?zone=Zone 2 and keeps the range', async () => {
		const updates: URLSearchParams[] = [];
		renderPage('?start=2026-12-15&end=2026-12-15', ({ searchParams }) =>
			updates.push(searchParams),
		);
		const tab = screen.getAllByRole('tab')[1];
		fireEvent.mouseDown(tab);
		fireEvent.click(tab);
		await waitFor(() => expect(updates.at(-1)?.get('zone')).toBe('Zone 2'));
		expect(updates.at(-1)?.get('start')).toBe('2026-12-15');
	});

	it('a stale ?zone=Zone 2 with no Zone 2 rows still renders the day block (empty state, never an error)', () => {
		state.zones = [{ zone: 'Zone 1', count: 1160 }];
		renderPage('?zone=Zone%202');
		expect(document.querySelector('[data-slot="stub-day"]')?.getAttribute('data-zone')).toBe(
			'Zone 2',
		);
	});
});
