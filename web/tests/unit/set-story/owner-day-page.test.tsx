// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetStoryDay } from '@/app/(dashboard)/set-story/_components/set-story-day';
import type { ChartId } from '@/config/charts';
import type { McRowInput } from '@/lib/mc-ownership';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import { usePairFilter } from '@/stores/pair-filter';
import type { SetStoryChart } from '@/types/sst';

const state = vi.hoisted(() => ({ owner: null as unknown }));
vi.mock('nuqs', async (importOriginal) => ({
	...(await importOriginal<typeof import('nuqs')>()),
	useQueryStates: () => [
		{ q: '', status: [], chart: 'all', dz: null, ws: false },
		() => Promise.resolve(new URLSearchParams()),
	],
}));
vi.mock('@/services/sst/get-sst-owner-days', () => ({ useSstOwnerDays: () => state.owner }));

afterEach(() => {
	cleanup();
	usePairFilter.setState({ hidden: [] });
});

/**
 * D44 on the day block: a day whose clock window holds only records of an earlier owner day shows ONE coherent message
 * (the pointer), never "No records on this trading day" next to it (F3 c); a chart hidden by a filter keeps its pointer
 * in the by-chart view (F2 b).
 */
const D0 = '2026-10-16';
const D1 = '2026-10-17';

const rec = (id: number, timestamp: string, story: string, status = 'None'): SstRecord => ({
	id,
	timestamp,
	date: timestamp.slice(0, 10),
	story_action: story,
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

const ROWS: Partial<Record<ChartId, McRowInput[]>> = {
	fxeth: [
		{ time: '2026-10-16 09:00:00', mcId: 'a', mr: '1' },
		{ time: '2026-10-17 06:55:00', mcId: 'a', mr: 'MCEND', exitType: 'cMCE' },
	],
};

function ownerOf(day: string, rows: typeof ROWS | null = ROWS, closes = true) {
	const byDay = ownerDaysOf({
		days: [day],
		clock: new Map([
			[D0, charts([rec(100, '2026-10-16T09:43:00+00:00', 'Inversion-nP-1SP', '#iSP')])],
			[
				D1,
				charts(
					closes ? [rec(42125, '2026-10-17T06:55:00+00:00', '0SP pink cMCE #Set=1')] : [],
				),
			],
		]),
		rows,
		loadedFrom: '2026-10-10',
		capped: [],
	});
	return {
		status: 'ready',
		byDay,
		notice: null,
		error: null,
		refetch: () => undefined,
	};
}

function view(day: string, mode: 'merge' | 'chart', owner = ownerOf(day)) {
	state.owner = owner;
	return render(
		<SetStoryDay
			day={day}
			zone="Zone 1"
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

describe('merged view of a day that only has pointers', () => {
	it('shows one coherent message plus the pointer, not "No records on this trading day"', () => {
		const { container } = view(D1, 'merge');
		const text = container.textContent ?? '';
		expect(text).not.toContain('No records on this trading day');
		expect(container.querySelectorAll('[data-slot="owner-pointer"]')).toHaveLength(1);
		expect(text).toContain('No records are listed on this trading day (16-17 Oct)');
		expect(text).toContain('belongs to 15-16 Oct');
		expect(container.querySelector('[data-slot="empty-state"]')).toBeNull();
	});

	it('keeps the plain empty state when the day has no records and no pointer', () => {
		const { container } = view(D1, 'merge', ownerOf(D1, ROWS, false));
		expect(container.textContent).toContain('No records on this trading day (16-17 Oct)');
		expect(container.querySelector('[data-slot="owner-pointer"]')).toBeNull();
	});
});

describe('by-chart view with a chart hidden by a filter', () => {
	it('keeps the pointer of the hidden chart (nothing hide)', () => {
		usePairFilter.setState({ hidden: ['fxeth'] });
		const { container } = view(D1, 'chart');
		const hidden = container.querySelector(
			'[data-slot="set-story-chart-hidden"][data-chart="fxeth"]',
		);
		expect(hidden).not.toBeNull();
		expect(hidden?.querySelectorAll('[data-slot="owner-pointer"]')).toHaveLength(1);
		expect(hidden?.textContent).toContain('belongs to 15-16 Oct');
	});
});
