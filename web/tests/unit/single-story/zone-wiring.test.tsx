// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import { zoneContextText } from '@/components/zone-note';
import { ZONE_NOT_CONFIGURED_TEXT } from '@/lib/trading-day';
import type { PipelineLiveStatus } from '@/types/pipeline';

/**
 * The Single Story page follows the ONE global zone (`?zone=`, verbatim, absent = Zone 1): the sst lookups, the owner-day
 * pipeline chunks and the pipeline rows are read for it, the live strip and the live status poll only exist for a zone the
 * live engine serves, and a zone the registry does not know says so on the page (no join, no live, no invented window).
 * Zone 1 requests carry no zone parameter at all.
 */
const DAY = '2026-12-15';

const state = vi.hoisted(() => ({
	search: '',
	zones: [] as { zone: string; count: number }[],
	live: undefined as PipelineLiveStatus | undefined,
	rangeArgs: [] as unknown[][],
	ownerArgs: [] as unknown[][],
	pipelineArgs: [] as unknown[][],
	liveEnabled: [] as unknown[],
	liveZones: [] as unknown[],
	range: undefined as { start: string; end: string } | undefined,
}));
vi.mock('next/navigation', () => ({
	usePathname: () => '/single-story/peth',
	useSearchParams: () => new URLSearchParams(state.search),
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
		isSuccess: true,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: (...args: unknown[]) => {
		state.rangeArgs.push(args);
		return {
			charts: [],
			isPending: false,
			isError: false,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/sst/get-sst-owner-days', () => ({
	useSstOwnerDays: (...args: unknown[]) => {
		state.ownerArgs.push(args);
		return {
			status: 'ready',
			byDay: new Map(),
			notice: null,
			error: null,
			refetch: () => undefined,
		};
	},
}));
vi.mock('@/services/pipeline/get-pipeline-live-status', () => ({
	usePipelineLiveStatus: (enabled?: boolean, zone?: string) => {
		state.liveZones.push(zone);
		state.liveEnabled.push(enabled);
		return { data: enabled === false ? undefined : state.live };
	},
}));
vi.mock('@/services/pipeline/get-pipeline-all', () => ({
	useGetPipelineAll: (...args: unknown[]) => {
		state.pipelineArgs.push(args);
		return {
			data: {
				range: { from: '2026-12-14', to: '2026-12-15', limit: 5000 },
				columns: [],
				byChart: { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
				total: 0,
				capped: [],
				unmapped: [],
			},
			isError: false,
			isPending: false,
		};
	},
}));

const BOTH = [
	{ zone: 'Zone 1', count: 1160 },
	{ zone: 'Zone 2', count: 1824 },
];

const openDay = {
	tradingDay: DAY,
	runStatus: 'loading',
	isFinal: false,
	rowsServed: 3,
	rowsProvisional: 3,
	rowsWithdrawn: 0,
	lastCycleAtEt: '2026-12-14T21:05:31-05:00',
	lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
	coverageComplete: null,
	coverage: [],
	dataAgeSeconds: 29,
	outcome: 'ok',
	charts: [],
	alerts: ['ALERT fxeth: feed start -> down (circuit_open)'],
} as unknown as PipelineLiveStatus['days'][number];

beforeEach(() => {
	state.search = '';
	state.zones = BOTH;
	state.live = { servingEnabled: true, horizonTd: '2026-11-30', days: [openDay], asOfEt: '' };
	state.rangeArgs = [];
	state.ownerArgs = [];
	state.pipelineArgs = [];
	state.liveEnabled = [];
	state.liveZones = [];
	state.range = { start: DAY, end: DAY };
});
afterEach(cleanup);

const view = (search: string) => {
	state.search = search;
	return render(
		<NuqsTestingAdapter searchParams={search}>
			<SingleStoryClient chartId="peth" />
		</NuqsTestingAdapter>,
	);
};
const lastOf = (args: unknown[][]) => args.at(-1) as unknown[];

describe('Single Story, Zone 1 (default)', () => {
	it('reads Zone 1 and sends no zone on the pipeline request or key (byte-identical to before)', () => {
		view('');
		expect(lastOf(state.rangeArgs)[1]).toBe('Zone 1');
		expect(lastOf(state.ownerArgs)[1]).toBe('Zone 1');
		const range = lastOf(state.pipelineArgs)[0] as Record<string, unknown>;
		expect(Object.keys(range).sort()).toEqual(['from', 'limit', 'to']);
		expect(state.liveEnabled.every((enabled) => enabled !== false)).toBe(true);
	});

	it('shows the Zone 1 note and the Zone 1 window in the head, never the Zone 1-only note', () => {
		view('');
		expect(screen.getByText(zoneContextText('Zone 1'), { exact: true })).toBeTruthy();
		expect(screen.getAllByText(/trading day starts 17:00 ET/).length).toBeGreaterThan(0);
		expect(screen.queryByText(/Zone 1 only/)).toBeNull();
	});

	it('the live strip shows the live day of a live zone', () => {
		view('');
		expect(document.querySelector('[data-slot="single-story-live"]')).not.toBeNull();
	});

	it('an empty ?zone= is the default too', () => {
		view('?zone=');
		expect(lastOf(state.rangeArgs)[1]).toBe('Zone 1');
		const range = lastOf(state.pipelineArgs)[0] as Record<string, unknown>;
		expect('zone' in range).toBe(false);
	});
});

describe('Single Story head line without a range', () => {
	it('capitalises only the literal "trading" prefix: Zone 1 sentence, a hand-typed zone name stays verbatim', () => {
		state.range = undefined;
		const head = () =>
			screen.getByRole('heading', { level: 1 }).parentElement?.textContent ?? '';
		view('');
		expect(head()).toContain('Trading day starts 17:00 ET');
		cleanup();
		view('?zone=zone%209');
		expect(head()).toContain('zone 9');
		expect(head()).not.toContain('Zone 9');
	});
});

describe('Single Story, Zone 2', () => {
	const SEARCH = '?zone=Zone%202';

	it('reads Zone 2 for the sst lookups, the owner-day join and the pipeline rows', () => {
		view(SEARCH);
		expect(lastOf(state.rangeArgs)[1]).toBe('Zone 2');
		expect(lastOf(state.ownerArgs)[1]).toBe('Zone 2');
		expect((lastOf(state.pipelineArgs)[0] as { zone?: string }).zone).toBe('Zone 2');
	});

	it('names the Zone 2 window and clock in the note and the head (D-56: ends 23:00)', () => {
		view(SEARCH);
		expect(screen.getByText(zoneContextText('Zone 2'))).toBeTruthy();
		expect(
			screen.getAllByText(/Zone 2 window 23:00 -> 07:00 -> 23:00 ET/).length,
		).toBeGreaterThan(0);
		expect(screen.queryByText(/trading day starts 17:00 ET/)).toBeNull();
	});

	it('polls and shows the live status of Zone 2, and its open day polls the owner windows', () => {
		view(SEARCH);
		expect(state.liveEnabled.every((enabled) => enabled === true)).toBe(true);
		expect(state.liveZones.every((zone) => zone === 'Zone 2')).toBe(true);
		expect(document.querySelector('[data-slot="single-story-live"]')).toBeTruthy();
		expect([...(lastOf(state.ownerArgs)[2] as Set<string>)]).toEqual([DAY]);
	});

	it('the chart switcher links carry the zone', () => {
		view(SEARCH);
		const links = [...document.querySelectorAll('nav[aria-label="Chart"] a')];
		expect(links.length).toBe(6);
		for (const link of links) expect(link.getAttribute('href')).toContain('zone=Zone+2');
	});

	it('every row of the recap (here: the empty day) is the chart of this zone, nothing hidden', () => {
		view(SEARCH);
		expect(screen.getByText(/No data for peth on/)).toBeTruthy();
	});
});

describe('Single Story, a zone the registry does not know', () => {
	it('keeps the typed zone verbatim, says the window is not configured and reads no Zone 1 window', () => {
		view('?zone=Zone%209');
		expect(lastOf(state.rangeArgs)[1]).toBe('Zone 9');
		expect(lastOf(state.ownerArgs)[1]).toBe('Zone 9');
		expect((lastOf(state.pipelineArgs)[0] as { zone?: string }).zone).toBe('Zone 9');
		expect(screen.getByText(zoneContextText('Zone 9'))).toBeTruthy();
		expect(screen.getAllByText(new RegExp(ZONE_NOT_CONFIGURED_TEXT)).length).toBeGreaterThan(0);
		expect(document.body.textContent).not.toContain('trading day starts 17:00 ET');
		expect(state.liveEnabled.every((enabled) => enabled === false)).toBe(true);
	});

	it('a zone missing from the zone list is flagged as having no records, never shown as Zone 1', () => {
		view('?zone=Zone%209');
		const note = document.querySelector('[data-slot="zone-unknown-note"]');
		expect(note?.textContent).toContain('Zone 9');
		expect(note?.textContent).toContain('no records');
	});

	it('a known zone has no such flag', () => {
		view('?zone=Zone%202');
		expect(document.querySelector('[data-slot="zone-unknown-note"]')).toBeNull();
	});
});
