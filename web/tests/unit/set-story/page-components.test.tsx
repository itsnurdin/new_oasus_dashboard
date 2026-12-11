// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	HiddenChartHeader,
	SetStoryChartGroup,
} from '@/app/(dashboard)/set-story/_components/chart-group';
import { KpiStrip, Tile } from '@/app/(dashboard)/set-story/_components/kpi-strip';
import { MergedTable } from '@/app/(dashboard)/set-story/_components/merged-table';
import { RecordCards } from '@/app/(dashboard)/set-story/_components/record-cards';
import { SstToolbar } from '@/app/(dashboard)/set-story/_components/toolbar';
import { computeKpis } from '@/app/(dashboard)/set-story/_lib/stats';
import { buildDayView } from '@/app/(dashboard)/set-story/_lib/view-model';
import type { SstRecord } from '@/schemas/sst';
import { toSetStoryCharts } from '@/services/sst/mappers';

afterEach(cleanup);

const NONE = { q: '', statuses: [], chart: 'all' as const };
const RECASE = /(^|\s)(uppercase|lowercase|capitalize)(\s|$)/;

function rec(id: number, timestamp: string, extra: Partial<SstRecord> = {}): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: 'Postzone',
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
		...extra,
	};
}

const charts = toSetStoryCharts({
	success: true,
	pairs_count: 2,
	data: [
		{
			pair: 'fx-ethusd',
			zone: 'Zone 1',
			status: null,
			count: 3,
			records: [
				rec(1, '2026-09-08T02:55:00Z'),
				rec(2, '2026-09-08T02:55:00Z'),
				rec(3, '2026-09-08T02:55:00Z', {
					status: '#dePrio',
					glossary: ['fail interrupt - {FSP.3-4}'],
				}),
			],
		},
		{
			pair: 'poly-ethusd',
			zone: 'Zone 1',
			status: null,
			count: 1,
			records: [rec(4, '2026-09-07T23:30:00Z', { detection_zone: 'Prezone' })],
		},
	],
});

function view(dir: 'asc' | 'desc' = 'asc', hidden: ('peth' | 'fxeth')[] = []) {
	return buildDayView({ charts, day: '2026-09-08', filters: NONE, hiddenCharts: hidden, dir });
}

describe('MergedTable', () => {
	it('renders every record as its own row with a context ref, pair tint, chart chip and ET separators', () => {
		const { container } = render(
			<MergedTable rows={view().merged} dayLabel="7-8 Sep" compact={false} />,
		);
		const rows = Array.from(container.querySelectorAll('[data-slot="sst-subrow"]'));
		expect(rows).toHaveLength(4);
		expect(rows.map((row) => row.getAttribute('data-record-id'))).toEqual(['4', '1', '2', '3']);
		const first = rows[0];
		expect(first.getAttribute('title')).toBe('peth · 7-8 Sep · 2026-09-07 23:30 ET');
		expect(first.getAttribute('aria-label')).toBe(first.getAttribute('title'));
		expect(first.getAttribute('data-chart')).toBe('peth');
		expect(first.getAttribute('data-day')).toBe('2026-09-08');
		expect(first.className).toContain('bg-pair-peth/6');
		expect(first.textContent).toContain('peth');
		expect(rows[1].className).toContain('bg-pair-fxeth/6');
		const separators = Array.from(container.querySelectorAll('[data-slot="sst-date-sep"]'));
		expect(separators.map((sep) => sep.textContent)).toEqual([
			'Mon 7 Sep 2026 ET',
			'Tue 8 Sep 2026 ET',
		]);
		expect(container.textContent).toContain('Time (ET)');
		expect(container.querySelector('thead')?.textContent).not.toContain('UTC');
	});

	it('shows HH:MM only in the time cell and never greys an sst row', () => {
		const { container } = render(
			<MergedTable rows={view().merged} dayLabel="7-8 Sep" compact />,
		);
		const time = container.querySelector('[data-slot="sst-subrow"] time');
		expect(time?.textContent).toBe('23:30');
		expect(container.innerHTML).not.toContain('not-in-prezone');
	});

	it('never re-cases text and keeps tokens verbatim', () => {
		const { container } = render(
			<MergedTable rows={view().merged} dayLabel="7-8 Sep" compact={false} />,
		);
		const classes = [container, ...Array.from(container.querySelectorAll('*'))].map(
			(element) => element.getAttribute('class') ?? '',
		);
		expect(classes.some((value) => RECASE.test(value))).toBe(false);
		expect(container.textContent).toContain('#dePrio');
		expect(container.textContent).toContain('fail interrupt - {FSP.3-4}');
	});
});

describe('SetStoryChartGroup', () => {
	const props = {
		day: '2026-09-08',
		dayLabel: '7-8 Sep',
		zone: 'Zone 1',
		filtered: false,
		layout: 'table' as const,
		dir: 'asc' as const,
		compact: false,
		onOpenChange: () => undefined,
	};

	it('keeps the anchor minute as three sub-rows with the time cell HH:MM only', () => {
		const section = view().sections.find((entry) => entry.chartLabel === 'fxeth');
		if (!section) throw new Error('missing fxeth');
		const { container } = render(<SetStoryChartGroup {...props} section={section} open />);
		const minute = container.querySelector('[data-minute="2026-09-08T02:55"]');
		expect(minute?.querySelectorAll('[data-slot="sst-subrow"]')).toHaveLength(3);
		expect(minute?.querySelector('th')?.textContent).toBe('02:55');
		const sub = minute?.querySelector('[data-slot="sst-subrow"]');
		expect(sub?.getAttribute('data-ref')).toBe('fxeth · 7-8 Sep · 2026-09-08 02:55 ET');
		const head = container.querySelector('thead')?.textContent ?? '';
		expect(head).toContain('Time (ET)');
		expect(head).toContain('Detection zone');
		expect(head).toContain('AQ #');
		const labels = Array.from(container.querySelectorAll('thead th')).map(
			(th) => th.textContent,
		);
		expect(labels).toEqual([
			'Detection zone',
			'Time (ET)',
			'Story action',
			'AQ #',
			'Glossary',
			'Status',
			'Max CAP',
		]);
		const first = container.querySelector('[data-slot="sst-subrow"]');
		expect(first?.firstElementChild?.tagName).toBe('TD');
		// The chart colour code sits on the card header (the drop-down bar), not on the column header.
		expect(container.querySelector('header')?.className).toContain('bg-pair-fxeth/15');
		expect(container.querySelector('thead')?.className ?? '').not.toContain('pair');
	});

	it('the recap tone darkens the whole table card and its head, in both themes via tokens', () => {
		const section = view().sections.find((entry) => entry.chartLabel === 'fxeth');
		if (!section) throw new Error('missing fxeth');
		const { container } = render(
			<SetStoryChartGroup {...props} section={section} open tone="recap" />,
		);
		const card = container.querySelector('[data-slot="set-story-chart"]');
		expect(card?.getAttribute('data-tone')).toBe('recap');
		expect(card?.className).toContain('bg-recap');
		expect(card?.className).not.toContain('bg-card');
		expect(container.querySelector('thead')?.className).toContain('bg-recap-head');
		expect(container.querySelector('header')?.className).toContain('bg-recap-head');
		expect(container.querySelector('[data-slot="sst-minute"] th')?.className).toContain(
			'bg-recap-head/40',
		);
	});

	it('D50: an empty chart of TD 11-01 carries the `data gap` pill with the DST reason; TD 11-02 and a normal day do not', () => {
		const empty = (day: string) =>
			buildDayView({
				charts,
				day,
				filters: NONE,
				hiddenCharts: [],
				dir: 'asc',
			}).sections.find((entry) => entry.chartLabel === 'pbtc');
		const pillOf = (day: string, dayLabel: string) => {
			const section = empty(day);
			if (!section) throw new Error('missing pbtc');
			const { container, unmount } = render(
				<SetStoryChartGroup
					{...props}
					day={day}
					dayLabel={dayLabel}
					section={section}
					open
				/>,
			);
			const pill = container.querySelector('[data-slot="data-gap-pill"]');
			const text = container.textContent ?? '';
			unmount();
			return { pill, text };
		};
		const gapDay = pillOf('2026-11-01', '31 Oct-1 Nov');
		expect(gapDay.text).toContain('No data for pbtc on 31 Oct-1 Nov');
		expect(gapDay.pill?.firstChild?.textContent).toBe('data gap');
		expect(gapDay.pill?.getAttribute('title')).toBe(
			'display rule D50: no data: US DST change day, Nov data starts cold at TD 11-02; candle data of pbtc is missing from 2026-10-31 17:00 to 2026-11-01 16:59 ET (1500 minutes, us_dst_change_cold_start). pbtc · 31 Oct-1 Nov · 2026-10-31 17:00 ET -> 2026-11-01 16:59 ET',
		);
		expect(pillOf('2026-11-02', '1-2 Nov').pill).toBeNull();
		expect(pillOf('2026-09-08', '7-8 Sep').pill).toBeNull();
	});

	it('says "No data for <chart> on <day>" for an empty chart', () => {
		const section = view().sections.find((entry) => entry.chartLabel === 'pbtc');
		if (!section) throw new Error('missing pbtc');
		render(<SetStoryChartGroup {...props} section={section} open />);
		expect(screen.getByText('No data for pbtc on 7-8 Sep')).toBeTruthy();
	});

	it('shows a hidden chart as a collapsed header with its record count', () => {
		const section = view('asc', ['fxeth']).sections.find(
			(entry) => entry.chartLabel === 'fxeth',
		);
		if (!section) throw new Error('missing fxeth');
		const { container } = render(<HiddenChartHeader section={section} />);
		expect(container.textContent).toContain('hidden by filter · 3 records');
		expect(container.querySelector('table')).toBeNull();
	});

	it('reverses minute groups for desc but keeps the sub-row order inside a minute', () => {
		const section = view().sections.find((entry) => entry.chartLabel === 'fxeth');
		if (!section) throw new Error('missing fxeth');
		const { container } = render(
			<SetStoryChartGroup {...props} section={section} dir="desc" open />,
		);
		const ids = Array.from(container.querySelectorAll('[data-slot="sst-subrow"]')).map((row) =>
			row.getAttribute('data-record-id'),
		);
		expect(ids).toEqual(['1', '2', '3']);
	});
});

describe('RecordCards', () => {
	it('renders one card per record with the ref, no hover lift and no accent bar', () => {
		const { container } = render(
			<RecordCards rows={view().merged} showChart tint compact={false} />,
		);
		const cards = Array.from(container.querySelectorAll('[data-slot="sst-card"]'));
		expect(cards).toHaveLength(4);
		expect(cards[1].getAttribute('data-ref')).toBe('fxeth · 7-8 Sep · 2026-09-08 02:55 ET');
		const html = container.innerHTML;
		expect(html).not.toMatch(/hover:-translate|hover:translate|before:/);
		expect(cards[0].className).toContain('rounded-xl');
	});
});

describe('KpiStrip and computeKpis', () => {
	it('a Tile caps its lines at the tile width so a long sub-line cannot widen the page (390 px overflow)', () => {
		const { container } = render(
			<dl>
				<Tile
					label="L"
					value="1"
					sub="a very long sub line that must be truncated inside the tile"
				/>
			</dl>,
		);
		const lines = container.querySelectorAll('dd');
		expect(lines).toHaveLength(2);
		for (const line of lines) expect(line.className).toContain('max-w-full');
	});

	it('computes the four tiles and shows N of M when filtered', () => {
		const kpis = computeKpis(charts, 2, '2026-09-08');
		expect(kpis).toMatchObject({ total: 4, shown: 2, active: 1, pre: 1, post: 3 });
		expect(kpis.last).toMatchObject({ time: '02:55', chart: 'fxeth' });
		const { container } = render(<KpiStrip kpis={kpis} filtered />);
		const tiles = container.querySelectorAll('[data-slot="kpi-tile"]');
		expect(tiles).toHaveLength(4);
		expect(tiles[0].textContent).toContain('2 of 4');
		expect(container.querySelector('svg')).toBeNull();
		expect(tiles[0].className).toContain('items-start');
		expect(tiles[0].className).not.toContain('items-center');
	});

	it('has no last record for an empty day', () => {
		const empty = toSetStoryCharts({ success: true, pairs_count: 0, data: [] });
		const kpis = computeKpis(empty, 0, '2026-09-08');
		expect(kpis.last).toBeNull();
		const { container } = render(<KpiStrip kpis={kpis} filtered={false} />);
		expect(container.textContent).toContain('no records');
	});
});

describe('SstToolbar', () => {
	const handlers = {
		onSearch: vi.fn(),
		onZone: vi.fn(),
		onWithStatus: vi.fn(),
		onMode: vi.fn(),
		onLayout: vi.fn(),
		onDir: vi.fn(),
		onCompact: vi.fn(),
		onToggleAll: vi.fn(),
	};
	const base = {
		q: '',
		zone: null,
		withStatus: false,
		mode: 'chart' as const,
		layout: 'table' as const,
		dir: 'asc' as const,
		compact: false,
		allOpen: true,
		...handlers,
	};

	it('has the data filters and the view switches, wired to their handlers', () => {
		render(<SstToolbar {...base} />);
		fireEvent.click(screen.getByRole('button', { name: 'Prezone' }));
		expect(handlers.onZone).toHaveBeenCalledWith('pre');
		fireEvent.click(screen.getByRole('button', { name: 'With status' }));
		expect(handlers.onWithStatus).toHaveBeenCalledWith(true);
		fireEvent.click(screen.getByRole('button', { name: 'Merge all charts' }));
		expect(handlers.onMode).toHaveBeenCalledWith('merge');
		fireEvent.click(screen.getByRole('button', { name: 'Story Cards' }));
		expect(handlers.onLayout).toHaveBeenCalledWith('cards');
		fireEvent.click(screen.getByRole('button', { name: 'Time desc' }));
		expect(handlers.onDir).toHaveBeenCalledWith('desc');
		fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
		expect(handlers.onToggleAll).toHaveBeenCalled();
		fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
		expect(handlers.onCompact).toHaveBeenCalledWith(true);
		expect(screen.getByRole('button', { name: 'By chart' }).getAttribute('aria-pressed')).toBe(
			'true',
		);
	});

	it('hides Expand/Collapse in merge mode', () => {
		render(<SstToolbar {...base} mode="merge" />);
		expect(screen.queryByRole('button', { name: 'Collapse all' })).toBeNull();
	});
});
