// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SingleStoryClient } from '@/app/(dashboard)/single-story/[chart]/client';
import type { PipelineLiveStatus } from '@/types/pipeline';
import type { SstLiveDay } from '@/types/sst';

/** D-48: the Single Story client polls only for an open live day of its range and shows the live strip; serving off = today. */
const DAY = '2026-12-15';

const state = vi.hoisted(() => ({
	live: undefined as PipelineLiveStatus | undefined,
	rangeArgs: [] as unknown[][],
	ownerArgs: [] as unknown[][],
	pipelineArgs: [] as unknown[][],
}));
vi.mock('next/navigation', () => ({
	usePathname: () => '/single-story/peth',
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
	usePipelineLiveStatus: () => ({ data: state.live }),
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

const openDay: SstLiveDay = {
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
};

beforeEach(() => {
	state.rangeArgs = [];
	state.ownerArgs = [];
	state.pipelineArgs = [];
});
afterEach(cleanup);

const view = () =>
	render(
		<NuqsTestingAdapter>
			<SingleStoryClient chartId="peth" />
		</NuqsTestingAdapter>,
	);

const lastOpen = (args: unknown[][], index: number) => [
	...((args.at(-1)?.[index] as ReadonlySet<string> | undefined) ?? []),
];

describe('Single Story live wiring (D-48)', () => {
	it('serving on with an open live day: strip shown, pipeline / sst / owner queries poll that day', () => {
		state.live = {
			servingEnabled: true,
			horizonTd: '2026-11-30',
			days: [openDay],
			asOfEt: '2026-12-14T21:06:00-05:00',
		};
		view();
		expect(screen.getByText('LIVE · provisional')).toBeTruthy();
		expect(screen.getAllByText('ALERT fxeth: feed start -> down (circuit_open)')).toHaveLength(
			1,
		);
		expect(state.pipelineArgs.at(-1)?.[2]).toBe(true);
		expect(lastOpen(state.rangeArgs, 2)).toEqual([DAY]);
		expect(lastOpen(state.ownerArgs, 2)).toEqual([DAY]);
	});

	it('D57: the status header reads the live day; charts lists no peth yet, so peth is pending (no bar yet)', () => {
		state.live = {
			servingEnabled: true,
			horizonTd: '2026-11-30',
			days: [openDay],
			asOfEt: '2026-12-14T21:06:00-05:00',
		};
		const { container } = view();
		const line = container.querySelector('[data-slot="status-day"]') as HTMLElement;
		expect(line.getAttribute('data-day')).toBe(DAY);
		expect(line.getAttribute('data-state')).toBe('pending');
		expect(line.textContent).toContain('no bar yet');
		expect(line.textContent).toContain('Latest HLOC none');
		expect(screen.queryByText('Trading day result')).toBeNull();
	});

	it('D57: a peth bar in the live day makes it running, HLOC from the live status', () => {
		state.live = {
			servingEnabled: true,
			horizonTd: '2026-11-30',
			days: [
				{
					...openDay,
					charts: [
						{
							chart: 'peth',
							pair: 'poly-ethusd',
							state: 'ok',
							reason: null,
							lastBarEt: '2026-12-14T21:04:00-05:00',
							srAddedBelow: 0,
							srAddedAbove: 0,
						},
					],
				},
			],
			asOfEt: '2026-12-14T21:06:00-05:00',
		};
		const { container } = view();
		const line = container.querySelector('[data-slot="status-day"]') as HTMLElement;
		expect(line.getAttribute('data-state')).toBe('running');
		expect(line.querySelector('[data-slot="status-hloc"]')?.textContent).toBe(
			'Latest HLOC 21:04 ET',
		);
	});

	it('serving off: no strip, nothing polls (the page of today)', () => {
		state.live = {
			servingEnabled: false,
			horizonTd: null,
			days: [],
			asOfEt: '2026-12-14T21:06:00-05:00',
		};
		const { container } = view();
		expect(screen.queryByText('LIVE · provisional')).toBeNull();
		expect(container.querySelector('[data-slot="single-story-live"]')).toBeNull();
		expect(state.pipelineArgs.at(-1)?.[2]).toBe(false);
		expect(lastOpen(state.rangeArgs, 2)).toEqual([]);
		expect(lastOpen(state.ownerArgs, 2)).toEqual([]);
	});
});
