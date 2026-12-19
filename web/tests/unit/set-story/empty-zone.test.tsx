// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetStoryDay } from '@/app/(dashboard)/set-story/_components/set-story-day';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { usePairFilter } from '@/stores/pair-filter';

/**
 * An empty day block names the zone, the chart and the trading day, for any zone name (Zone 1 stays as it was in the
 * chart cards; the title names the zone only when it is not the default).
 */
const state = vi.hoisted(() => ({ owner: null as unknown }));
vi.mock('nuqs', async (importOriginal) => ({
	...(await importOriginal<typeof import('nuqs')>()),
	useQueryStates: () => [
		{ q: '', status: [], chart: 'all', dz: null, ws: false },
		() => Promise.resolve(new URLSearchParams()),
	],
}));
vi.mock('@/services/sst/get-sst-owner-days', () => ({ useSstOwnerDays: () => state.owner }));

const DAY = '2026-12-15';

function emptyOwner() {
	const empty = toSetStoryCharts({ success: true, pairs_count: 0, data: [] });
	return {
		status: 'ready',
		byDay: ownerDaysOf({
			days: [DAY],
			clock: new Map([[DAY, empty]]),
			rows: null,
			loadedFrom: '2026-12-01',
			capped: [],
		}),
		notice: null,
		error: null,
		refetch: () => undefined,
	};
}

function view(zone: string, mode: 'merge' | 'chart') {
	state.owner = emptyOwner();
	return render(
		<SetStoryDay
			day={DAY}
			zone={zone}
			showHeading={false}
			mode={mode}
			layout="table"
			dir="asc"
			compact={false}
			bulk={{ open: true, epoch: 0 }}
			onClearFilters={() => undefined}
		/>,
	);
}

beforeEach(() => {
	state.owner = null;
});
afterEach(() => {
	cleanup();
	usePairFilter.setState({ hidden: [] });
});

describe('empty day block names zone, chart and day', () => {
	it('merged view, non-default zone: title and description carry the zone, "all charts" and the day', () => {
		view('Zone 9', 'merge');
		expect(screen.getByText(/No records on this trading day \(.*\) in Zone 9/)).toBeTruthy();
		expect(document.body.textContent).toContain(`Zone 9 · all charts · ${DAY}`);
	});

	it('merged view, Zone 1: the title keeps its original wording', () => {
		view('Zone 1', 'merge');
		const title = screen.getByText(/No records on this trading day/);
		expect(title.textContent).not.toContain(' in Zone');
		expect(document.body.textContent).toContain(`Zone 1 · all charts · ${DAY}`);
	});

	it('by-chart view: every chart card names chart, pair, day and the zone', () => {
		view('Zone 4', 'chart');
		const refs = [...document.querySelectorAll('p.font-mono')].map((node) => node.textContent);
		expect(refs.some((text) => text?.includes(`peth · poly-ethusd · ${DAY} · Zone 4`))).toBe(
			true,
		);
	});
});
