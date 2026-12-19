// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
	HiddenChartHeader,
	SetStoryChartGroup,
} from '@/app/(dashboard)/set-story/_components/chart-group';
import { MergedTable } from '@/app/(dashboard)/set-story/_components/merged-table';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { buildSetStoryCsv } from '@/app/(dashboard)/set-story/_lib/csv';
import { computeKpis } from '@/app/(dashboard)/set-story/_lib/stats';
import {
	buildDayView,
	contextRefOf,
	storedVisibleCharts,
} from '@/app/(dashboard)/set-story/_lib/view-model';
import type { ChartId } from '@/config/charts';
import type { McRowInput } from '@/lib/mc-ownership';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { SetStoryChart } from '@/types/sst';

afterEach(cleanup);

/**
 * D44 on the pages: a record whose MC started on an earlier trading day is listed there with a `clock day` pill and its
 * stored text; the day it left shows a pointer line (never "No data" while a pointer exists).
 */
const D0 = '2026-10-16';
const D1 = '2026-10-17';
const NONE = { q: '', statuses: [], chart: 'all' as const };

function rec(id: number, timestamp: string, story: string, status = 'None'): SstRecord {
	return {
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
	};
}

const OPEN = rec(100, '2026-10-16T09:43:00+00:00', 'Inversion-nP-1SP', '#iSP');
const CLOSE = rec(42125, '2026-10-17T06:55:00+00:00', '0SP pink cMCE #Set=1', '#dePrio #iSP');

function charts(records: SstRecord[], status: string | null): SetStoryChart[] {
	return toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [{ pair: 'fx-ethusd', zone: 'Zone 1', status, count: records.length, records }],
	});
}

const ROWS: Partial<Record<ChartId, McRowInput[]>> = {
	fxeth: [
		{ time: '2026-10-16 09:00:00', mcId: 'a', mr: '1' },
		{ time: '2026-10-17 06:55:00', mcId: 'a', mr: 'MCEND', exitType: 'cMCE' },
	],
};

function owned(days: string[], d0: SstRecord[] = [OPEN], d1: SstRecord[] = [CLOSE]) {
	return ownerDaysOf({
		days,
		clock: new Map([
			[D0, charts(d0, d0.length > 0 ? '#iSP' : null)],
			[D1, charts(d1, d1.length > 0 ? '#dePrio #iSP' : null)],
		]),
		rows: ROWS,
		loadedFrom: '2026-10-10',
		capped: [],
	});
}

function viewOf(day: string, source: readonly SetStoryChart[]) {
	return buildDayView({
		charts: source,
		day,
		filters: { ...NONE, zone: null, withStatus: false },
		hiddenCharts: [],
		dir: 'asc',
	});
}

const GROUP = {
	zone: 'Zone 1',
	filtered: false,
	layout: 'table' as const,
	dir: 'asc' as const,
	compact: false,
	onOpenChange: () => undefined,
};

function fxSection(day: string, source: readonly SetStoryChart[]) {
	const section = viewOf(day, source).sections.find((entry) => entry.chartLabel === 'fxeth');
	if (!section) throw new Error('fxeth section missing');
	return section;
}

describe('owner-day pill on the owner day', () => {
	const source = owned([D0]).get(D0)?.charts ?? [];

	it('shows the stored text and a `clock day 16-17 Oct` pill with the full context in title and sr-only text', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D0}
				dayLabel="15-16 Oct"
				section={fxSection(D0, source)}
				open
			/>,
		);
		const rows = container.querySelectorAll('[data-slot="sst-subrow"]');
		expect(rows).toHaveLength(2);
		const moved = container.querySelector('[data-record-id="42125"]');
		expect(moved?.textContent).toContain('0SP pink cMCE #Set=1');
		const pill = moved?.querySelector('[data-slot="owner-day-pill"]');
		expect(pill?.textContent).toContain('clock day 16-17 Oct');
		const title = pill?.getAttribute('title') ?? '';
		for (const part of [
			'fxeth',
			'16-17 Oct',
			'2026-10-17 06:55 ET',
			'15-16 Oct',
			'counted by C on the clock day',
			'#Set',
			'0SP / 1SP',
			'#tSP',
			'stay as stored',
		]) {
			expect(title).toContain(part);
		}
		expect(pill?.querySelector('.sr-only')?.textContent).toContain('fxeth');
		expect(
			container.querySelector('[data-record-id="100"] [data-slot="owner-day-pill"]'),
		).toBeNull();
	});

	it('names the OWNER day (the day it is listed under) in the row context, and the clock day in the text', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D0}
				dayLabel="15-16 Oct"
				section={fxSection(D0, source)}
				open
			/>,
		);
		const moved = container.querySelector('[data-record-id="42125"]');
		expect(moved?.getAttribute('data-day')).toBe(D0);
		expect(moved?.getAttribute('data-ref')).toBe(
			'fxeth · 15-16 Oct · 2026-10-17 06:55 ET (clock day 16-17 Oct)',
		);
		expect(moved?.getAttribute('aria-label')).toBe(moved?.getAttribute('data-ref'));
		expect(moved?.getAttribute('title')).toBe(moved?.getAttribute('data-ref'));
	});

	it('shows the latest status of the owner-day records in the card header, and the 2-record count', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D0}
				dayLabel="15-16 Oct"
				section={fxSection(D0, source)}
				open
			/>,
		);
		const header = container.querySelector('header')?.textContent ?? '';
		expect(header).toContain('2 records');
		expect(header).toContain('#dePrio');
		expect(header).toContain('#iSP');
	});

	it('shows the pill in the card layout and in the merged table too (one SstTailCells / card, no second copy)', () => {
		const view = viewOf(D0, source);
		const cards = render(<RecordCards rows={view.merged} showChart tint compact={false} />);
		expect(cards.container.querySelectorAll('[data-slot="owner-day-pill"]')).toHaveLength(1);
		cleanup();
		const merged = render(
			<MergedTable rows={view.merged} dayLabel="15-16 Oct" compact={false} />,
		);
		expect(merged.container.querySelectorAll('[data-slot="owner-day-pill"]')).toHaveLength(1);
	});
});

describe('pointer line on the clock day the record left', () => {
	const source = owned([D1]).get(D1)?.charts ?? [];

	it('replaces "No data" with one pointer line: count, owner day, MC id and start, link to the owner day', () => {
		const section = fxSection(D1, source);
		expect(section.total).toBe(0);
		expect(section.state).toBe('moved-away');
		const { container } = render(
			<SetStoryChartGroup {...GROUP} day={D1} dayLabel="16-17 Oct" section={section} open />,
		);
		expect(container.textContent).not.toContain('No data for fxeth');
		const lines = container.querySelectorAll('[data-slot="owner-pointer"]');
		expect(lines).toHaveLength(1);
		const text = lines[0].textContent ?? '';
		expect(text).toContain('1 record at 2026-10-17 06:55 ET belongs to 15-16 Oct');
		expect(text).toContain('MC a started 2026-10-16 09:00 ET');
		expect(text).toContain('listed there');
		expect(lines[0].querySelector('a')?.getAttribute('href')).toBe(
			'/set-story?start=2026-10-16&end=2026-10-16',
		);
		const title = lines[0].getAttribute('title') ?? '';
		expect(title).toContain('fxeth');
		expect(title).toContain('16-17 Oct');
		expect(title).toContain('15-16 Oct');
		expect(title).toContain('2026-10-17 06:55 ET');
	});

	it('(F1 d) the VISIBLE line names chart, record ET minute, clock day, owner day and MC id; title kept, sr-only note added', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D1}
				dayLabel="16-17 Oct"
				section={fxSection(D1, source)}
				open
			/>,
		);
		const line = container.querySelector('[data-slot="owner-pointer"]');
		const visible = Array.from(line?.childNodes ?? [])
			.filter((node) => !(node instanceof Element && node.classList.contains('sr-only')))
			.map((node) => node.textContent)
			.join('');
		for (const part of ['fxeth', '16-17 Oct', '2026-10-17 06:55 ET', '15-16 Oct', 'MC a']) {
			expect(visible, part).toContain(part);
		}
		expect(line?.getAttribute('title')).toContain('2026-10-17 06:55 ET');
		const note = line?.querySelector('.sr-only')?.textContent ?? '';
		for (const part of ['2026-10-17', '2026-10-16', 'counted by C on the clock day']) {
			expect(note, part).toContain(part);
		}
	});

	it('(P-3) the sr-only note is separated from the visible text, so textContent does not run the words together', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D1}
				dayLabel="16-17 Oct"
				section={fxSection(D1, source)}
				open
			/>,
		);
		const line = container.querySelector('[data-slot="owner-pointer"]');
		const text = line?.textContent ?? '';
		expect(text).toContain('Stored on clock day');
		expect(text).not.toMatch(/\wStored on clock day/);
		expect(text).toMatch(/listed there\s+Stored on clock day/);
	});

	it('shows the pointer of a chart HIDDEN by a filter on its collapsed header (nothing hide, F2 b)', () => {
		const view = buildDayView({
			charts: source,
			day: D1,
			filters: { ...NONE, zone: null, withStatus: false },
			hiddenCharts: ['fxeth'],
			dir: 'asc',
		});
		const section = view.sections.find((entry) => entry.chartLabel === 'fxeth');
		if (!section) throw new Error('fxeth section missing');
		expect(section.state).toBe('hidden');
		const { container } = render(<HiddenChartHeader section={section} />);
		expect(container.textContent).toContain('hidden by filter · 0 records');
		const lines = container.querySelectorAll('[data-slot="owner-pointer"]');
		expect(lines).toHaveLength(1);
		expect(lines[0].textContent).toContain('belongs to 15-16 Oct');
	});

	it('stays visible when the card is collapsed (the pointer is part of the header area)', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D1}
				dayLabel="16-17 Oct"
				section={fxSection(D1, source)}
				open={false}
			/>,
		);
		expect(container.querySelectorAll('[data-slot="owner-pointer"]')).toHaveLength(1);
	});

	it('uses the href of the page that hosts the group (Single Story recap passes its own)', () => {
		const { container } = render(
			<SetStoryChartGroup
				{...GROUP}
				day={D1}
				dayLabel="16-17 Oct"
				section={fxSection(D1, source)}
				open
				ownerHref={(day) => `/single-story/fxeth?start=${day}&end=${day}`}
			/>,
		);
		expect(container.querySelector('[data-slot="owner-pointer"] a')?.getAttribute('href')).toBe(
			'/single-story/fxeth?start=2026-10-16&end=2026-10-16',
		);
	});

	it('carries the active zone on a pointer link (Zone 2 only; Zone 1 href unchanged)', () => {
		const href = (zone: string) => {
			const { container } = render(
				<SetStoryChartGroup
					{...GROUP}
					zone={zone}
					day={D1}
					dayLabel="16-17 Oct"
					section={fxSection(D1, source)}
					open
				/>,
			);
			const value = container
				.querySelector('[data-slot="owner-pointer"] a')
				?.getAttribute('href');
			cleanup();
			return value;
		};
		expect(href('Zone 1')).toBe('/set-story?start=2026-10-16&end=2026-10-16');
		expect(href('Zone 2')).toBe('/set-story?start=2026-10-16&end=2026-10-16&zone=Zone+2');
	});

	it('carries the active zone on the pointer of a hidden chart header', () => {
		const view = buildDayView({
			charts: source,
			day: D1,
			filters: { ...NONE, zone: null, withStatus: false },
			hiddenCharts: ['fxeth'],
			dir: 'asc',
		});
		const section = view.sections.find((entry) => entry.chartLabel === 'fxeth');
		if (!section) throw new Error('fxeth section missing');
		const { container } = render(<HiddenChartHeader section={section} zone="Zone 2" />);
		expect(
			container.querySelector('[data-slot="owner-pointer"] a')?.getAttribute('href'),
		).toContain('zone=Zone+2');
	});

	it('keeps "No data" when the chart has neither records nor a pointer', () => {
		const empty = owned([D1], [], []).get(D1)?.charts ?? [];
		const section = fxSection(D1, empty);
		expect(section.state).toBe('no-data');
		const { container } = render(
			<SetStoryChartGroup {...GROUP} day={D1} dayLabel="16-17 Oct" section={section} open />,
		);
		expect(container.textContent).toContain('No data for fxeth on 16-17 Oct');
		expect(container.querySelector('[data-slot="owner-pointer"]')).toBeNull();
	});

	it('lists the pointer next to the records of the day (a chart that kept some and lost one)', () => {
		const late = rec(200, '2026-10-17T11:37:00+00:00', 'nP-0SP AQH xPip');
		const both = owned([D1], [OPEN], [CLOSE, late]).get(D1)?.charts ?? [];
		const section = fxSection(D1, both);
		expect(section.state).toBe('rows');
		const { container } = render(
			<SetStoryChartGroup {...GROUP} day={D1} dayLabel="16-17 Oct" section={section} open />,
		);
		expect(container.querySelectorAll('[data-slot="owner-pointer"]')).toHaveLength(1);
		expect(container.querySelectorAll('[data-slot="sst-subrow"]')).toHaveLength(1);
	});
});

describe('day view, KPIs and CSV are built from the owner-day records', () => {
	const sourceD0 = owned([D0]).get(D0)?.charts ?? [];
	const sourceD1 = owned([D1]).get(D1)?.charts ?? [];

	it('counts the pointers of the day and keeps the day "empty" state about records only', () => {
		const view = viewOf(D1, sourceD1);
		expect(view.total).toBe(0);
		expect(view.empty).toBe('no-records');
		expect(view.pointers.map((pointer) => pointer.count)).toEqual([1]);
	});

	it('KPIs count the moved record on its owner day; its last-record context names both days', () => {
		const view = viewOf(D0, sourceD0);
		const kpis = computeKpis(sourceD0, view.shown, D0);
		expect(kpis.total).toBe(2);
		expect(kpis.active).toBe(2);
		expect(kpis.last).toMatchObject({ time: '06:55', chart: 'fxeth' });
		expect(kpis.last?.ref).toBe(
			'fxeth · 15-16 Oct · 2026-10-17 06:55 ET (clock day 16-17 Oct)',
		);
		expect(computeKpis(sourceD1, 0, D1).total).toBe(0);
	});

	it('the owner-day CSV lists the moved record with its STORED clock timestamp and the owner trading day', () => {
		const csv = buildSetStoryCsv(storedVisibleCharts(viewOf(D0, sourceD0)), D0);
		const line = csv.split('\r\n').find((entry) => entry.includes(',42125,'));
		expect(
			line?.startsWith(
				'fxeth,2026-10-16,15-16 Oct,2026-10-17 06:55 ET,42125,2026-10-17T06:55:00+00:00,',
			),
		).toBe(true);
		expect(line).toContain('0SP pink cMCE #Set=1');
		expect(csv).not.toContain('displayOwner');
		const left = buildSetStoryCsv(storedVisibleCharts(viewOf(D1, sourceD1)), D1);
		expect(left).not.toContain(',42125,');
	});

	it('contextRefOf: a record without an owner mark keeps the clock-day context (existing behaviour)', () => {
		expect(contextRefOf('fxeth', D1, CLOSE).text).toBe(
			'fxeth · 16-17 Oct · 2026-10-17 06:55 ET',
		);
	});
});
