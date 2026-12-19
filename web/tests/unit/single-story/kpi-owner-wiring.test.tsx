// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/types/sst';

const DAY = '2026-10-16';

const state = vi.hoisted(() => ({ clock: [] as unknown[], owner: new Map<string, unknown>() }));
vi.mock('next/navigation', () => ({
	usePathname: () => '/single-story/fxeth',
	useSearchParams: () => new URLSearchParams(`?start=${DAY}&end=${DAY}`),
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
	useSstZones: () => ({
		data: [{ zone: 'Zone 1', count: 1 }],
		isSuccess: true,
		isError: false,
		isPending: false,
	}),
}));
vi.mock('@/services/sst/get-sst-range', () => ({
	useSstRange: () => ({
		charts: state.clock,
		isPending: false,
		isError: false,
		error: null,
		refetch: () => undefined,
	}),
}));
vi.mock('@/services/sst/get-sst-owner-days', () => ({
	useSstOwnerDays: () => ({
		status: 'ready',
		byDay: state.owner,
		notice: null,
		error: null,
		refetch: () => undefined,
	}),
}));
// D-48: no live Single Story day (the status is unknown, as after a 503 ledger not installed).
vi.mock('@/services/pipeline/get-pipeline-live-status', () => ({
	usePipelineLiveStatus: () => ({ data: undefined }),
}));
vi.mock('@/services/pipeline/get-pipeline-all', () => ({
	useGetPipelineAll: () => ({
		data: {
			range: { from: '2026-10-16', to: '2026-10-18', limit: 5000 },
			columns: [],
			byChart: { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] },
			total: 0,
			capped: [],
			unmapped: [],
		},
		isError: false,
		isPending: false,
	}),
}));

afterEach(cleanup);

const rec = (id: number, timestamp: string, status: string): SstRecord => ({
	id,
	timestamp,
	date: timestamp.slice(0, 10),
	story_action: 'RT pink normal xPip #Set=1',
	type: null,
	detection_zone: 'Postzone',
	status,
	pips: null,
	aq_num: null,
	aq_type: null,
	action: null,
	glossary: [],
});

const charts = (records: SstRecord[]): SetStoryChart[] =>
	toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [{ pair: 'fx-ethusd', zone: 'Zone 1', status: null, count: records.length, records }],
	});

/** The text of one KPI tile of the strip: [value, sub]. */
function tile(container: HTMLElement, label: string): string[] {
	const term = Array.from(container.querySelectorAll('[data-slot="kpi-tile"] dt')).find(
		(node) => node.textContent === label,
	);
	return Array.from(term?.parentElement?.querySelectorAll('dd') ?? []).map(
		(node) => node.textContent ?? '',
	);
}

/**
 * D44: the KPI strip of the Single Story page counts the records the OWNER-day listing lists (the recap below it), not the
 * clock window. The two sources differ here on purpose: the clock window holds three records (two with a status, last at
 * 21:30), the owner listing one (no status, 09:43).
 */
describe('Single Story KPI strip reads the owner-day records (D44)', () => {
	it('Total records, Active status and Last record come from the owner listing, not from the clock window', () => {
		state.clock = charts([
			rec(1, '2026-10-16T09:43:00+00:00', 'None'),
			rec(2, '2026-10-16T12:00:00+00:00', '#iSP'),
			rec(3, '2026-10-16T21:30:00+00:00', '#tSP-1'),
		]);
		state.owner = new Map([
			[DAY, { charts: charts([rec(1, '2026-10-16T09:43:00+00:00', 'None')]) }],
		]);
		const { container } = render(
			<NuqsTestingAdapter searchParams={`?start=${DAY}&end=${DAY}`}>
				<SingleStoryClient chartId="fxeth" />
			</NuqsTestingAdapter>,
		);
		expect(tile(container, 'Total records')[0]).toBe('1');
		expect(tile(container, 'Active status')).toEqual(['0', 'of 1 with a status']);
		expect(tile(container, 'Last record')).toEqual(['09:43 ET', 'fxeth']);
	});
});
