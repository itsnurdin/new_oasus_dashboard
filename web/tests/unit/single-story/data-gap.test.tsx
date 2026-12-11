// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LogicCard } from '@/app/(dashboard)/single-story/_components/logic-card';
import { McSection } from '@/app/(dashboard)/single-story/_components/mc-section';
import {
	buildPipelineView,
	groupByMc,
	type PipelineInput,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import type { ChartId } from '@/config/charts';
import { DATA_GAPS, dataGapNote } from '@/lib/data-gaps';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

afterEach(cleanup);

/** D39: an MC whose interval overlaps a documented candle hole carries ONE `data gap` pill (display only). */
const COLUMNS = ['time', 'MR', 'MC_id'] as const;
const rowOf = (id: string, time: string, mcId: string, mr = '1'): PipelineRow => ({
	id,
	cells: { time, MC_id: mcId, MR: mr, action: '' },
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: '',
	entryType: '',
	exitType: '',
});
const RANGE = { from: '2026-10-16', to: '2026-10-17' };

/** fxeth 16 Oct: MC 9b6b902a 08:38 -> MCEND 17 Oct 06:55 (rows of the id follow until 09:37, D40) spans the hole 16 Oct 17:00 .. 17 Oct 06:33. */
const ROWS: PipelineRow[] = [
	rowOf('a1', '2026-10-16 08:38:00', '9b6b902a'),
	rowOf('a2', '2026-10-16 09:43:00', '9b6b902a'),
	rowOf('a3', '2026-10-16 16:50:00', '9b6b902a'),
	rowOf('a4', '2026-10-17 06:40:00', '9b6b902a'),
	rowOf('a5', '2026-10-17 06:55:00', '9b6b902a', 'MCEND'),
	rowOf('a6', '2026-10-17 07:36:00', '9b6b902a', '3'),
	rowOf('a7', '2026-10-17 09:37:00', '9b6b902a', '3'),
	rowOf('b1', '2026-10-17 10:00:00', '11111111'),
	rowOf('b2', '2026-10-17 10:30:00', '11111111', 'MCEND'),
	rowOf('z1', '2026-10-16 10:00:00', '22222222'),
	rowOf('z2', '2026-10-16 16:59:00', '22222222', 'MCEND'),
];

const NOTE =
	'display rule D39: candle data of fxeth is missing from 2026-10-16 17:00 to 2026-10-17 06:33 ET (814 minutes, fx_history_boundary_hole); this MC spans the gap, so its length and end are an artefact of the archive, not market behaviour. fxeth · 15-16 Oct · 2026-10-16 08:38 ET -> 2026-10-17 09:37 ET';

function renderCards(chart: ChartId, rows: PipelineRow[]) {
	const view = buildPipelineView(chart, rows, input, createPrezoneIndex([]), RANGE);
	const groups = groupByMc(view);
	const rendered = render(
		<McSection chart={chart} groups={groups} columns={COLUMNS} rowCount={view.length} />,
	);
	const pills = Array.from(
		rendered.container.querySelectorAll<HTMLElement>('[data-slot="data-gap-pill"]'),
	);
	return { ...rendered, view, groups, pills };
}

describe('DataGapPill', () => {
	it('shows the text "data gap"; title and sr-only text carry the note verbatim', () => {
		const { container } = render(<DataGapPill note={NOTE} />);
		const pill = container.querySelector('[data-slot="data-gap-pill"]') as HTMLElement;
		expect(pill.firstChild?.textContent).toBe('data gap');
		expect(pill.getAttribute('title')).toBe(NOTE);
		expect(pill.querySelector('.sr-only')?.textContent).toBe(` (${NOTE})`);
		expect(pill.className).not.toMatch(/uppercase|capitalize|lowercase|dark:/);
		expect(pill.className).toContain('border-border');
		expect(pill.className).toContain('text-muted-foreground');
	});
});

describe('pipeline view: mcGaps of an MC', () => {
	it('lists the hole on every row of the MC that spans it, none on the others', () => {
		const view = buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), RANGE);
		const byMc = (mc: string) => view.filter((row) => row.groupId === mc);
		for (const row of byMc('9b6b902a')) {
			expect(row.mcGaps.map((hole) => hole.cause)).toEqual(['fx_history_boundary_hole']);
		}
		expect(byMc('11111111').every((row) => row.mcGaps.length === 0)).toBe(true);
		// ends a minute before the hole: not affected
		expect(byMc('22222222').every((row) => row.mcGaps.length === 0)).toBe(true);
	});

	it('does not change ownership, the row count or the kinds', () => {
		const view = buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), RANGE);
		expect(view).toHaveLength(11);
		const groups = groupByMc(view);
		expect(groups.map((group) => group.gaps.length)).toEqual([1, 0, 0]);
		expect(groups.map((group) => group.rows.length)).toEqual([7, 2, 2]);
		expect(verdictOf('fxeth', groups).crossing).toBe(1);
	});

	it('other charts are unaffected by the same rows', () => {
		for (const chart of ['peth', 'pbtc', 'aeth', 'abtc'] as const) {
			const view = buildPipelineView(chart, ROWS, input, createPrezoneIndex([]), RANGE);
			expect(view.every((row) => row.mcGaps.length === 0)).toBe(true);
		}
	});

	it('Sept rows of fxeth are unaffected', () => {
		const sept = ROWS.map((row) =>
			rowOf(
				row.id,
				(row.cells.time ?? '').replace('2026-10-', '2026-09-'),
				row.cells.MC_id ?? '',
				row.cells.MR,
			),
		);
		const view = buildPipelineView('fxeth', sept, input, createPrezoneIndex([]), {
			from: '2026-09-16',
			to: '2026-09-17',
		});
		expect(view.length).toBeGreaterThan(0);
		expect(view.every((row) => row.mcGaps.length === 0)).toBe(true);
	});

	it('uses the last row for an MC without MCEND (running or closed without MCEND)', () => {
		const running = [
			rowOf('r1', '2026-10-16 15:00:00', 'run'),
			rowOf('r2', '2026-10-17 07:00:00', 'run'),
		];
		const spanning = buildPipelineView('fxeth', running, input, createPrezoneIndex([]), RANGE);
		expect(spanning.every((row) => row.mcGaps.length === 1)).toBe(true);
		const before = [
			rowOf('r1', '2026-10-16 15:00:00', 'run'),
			rowOf('r2', '2026-10-16 16:59:00', 'run'),
		];
		const none = buildPipelineView('fxeth', before, input, createPrezoneIndex([]), RANGE);
		expect(none.every((row) => row.mcGaps.length === 0)).toBe(true);
	});

	it('an MC spanning two holes lists both', () => {
		const long = [
			rowOf('w1', '2026-10-01 10:00:00', 'long'),
			rowOf('w2', '2026-10-12 10:00:00', 'long', 'MCEND'),
		];
		const view = buildPipelineView('fxbtc', long, input, createPrezoneIndex([]), {
			from: '2026-10-01',
			to: '2026-10-12',
		});
		expect(view[0]?.mcGaps.map((hole) => hole.start)).toEqual([
			'2026-10-02 17:00',
			'2026-10-09 17:00',
		]);
		expect(DATA_GAPS.length).toBeGreaterThan(2);
	});
});

describe('McSection: one data gap pill per affected MC card', () => {
	it('shows one pill, only on the MC that spans the hole', () => {
		const { pills, container } = renderCards('fxeth', ROWS);
		expect(pills).toHaveLength(1);
		const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="mc-card"]'));
		expect(
			cards.map((card) => card.querySelectorAll('[data-slot="data-gap-pill"]').length),
		).toEqual([1, 0, 0]);
		expect(cards[0]?.dataset.mc).toBe('9b6b902a');
	});

	it('title and sr-only text are the D39 sentence plus chart, trading day and the MC times', () => {
		const { pills } = renderCards('fxeth', ROWS);
		const pill = pills[0] as HTMLElement;
		expect(pill.firstChild?.textContent).toBe('data gap');
		expect(pill.getAttribute('title')).toBe(NOTE);
		expect(pill.querySelector('.sr-only')?.textContent).toBe(` (${NOTE})`);
		expect(NOTE).toBe(
			dataGapNote(
				'fxeth',
				DATA_GAPS.find(
					(hole) => hole.chart === 'fxeth' && hole.start === '2026-10-16 17:00',
				) ?? DATA_GAPS[0],
				'2026-10-16 08:38:00',
				'2026-10-17 09:37:00',
			),
		);
	});

	it('the pill note ends where the card header ends: the last row when non-MCEND rows follow the MCEND, the MCEND minute when only a second MCEND row does', () => {
		const second = [
			rowOf('q1', '2026-10-16 08:38:00', 'qqqqqqqq'),
			rowOf('q2', '2026-10-17 06:55:00', 'qqqqqqqq', 'MCEND'),
			rowOf('q3', '2026-10-17 07:10:00', 'qqqqqqqq', 'MCEND'),
		];
		const { pills, container } = renderCards('fxeth', second);
		expect(pills[0]?.getAttribute('title')).toMatch(
			/2026-10-16 08:38 ET -> 2026-10-17 06:55 ET$/,
		);
		expect(container.querySelector('[data-slot="mc-span"]')?.textContent).toBe(
			'2026-10-16 08:38 ET -> 2026-10-17 06:55 ET',
		);
		const open = renderCards('fxeth', ROWS);
		expect(open.pills[0]?.getAttribute('title')).toMatch(/-> 2026-10-17 09:37 ET$/);
	});

	it('shows the MC span (first row -> MCEND minute, last row named after it) and keeps the row count', () => {
		const { container } = renderCards('fxeth', ROWS);
		const span = container.querySelector('[data-slot="mc-span"]') as HTMLElement;
		expect(span.textContent).toBe(
			'2026-10-16 08:38 ET -> 2026-10-17 06:55 ET, last row 2026-10-17 09:37 ET',
		);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('shows no pill for another chart or a Sept range', () => {
		expect(renderCards('peth', ROWS).pills).toHaveLength(0);
	});
});

describe('LogicCard: the crossing list shows the same pill', () => {
	it('one pill on the crossing MC that spans the hole', () => {
		const view = buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), RANGE);
		const groups = groupByMc(view);
		const crossing = groups.filter((group) => group.carry > 0 || group.tail > 0);
		expect(crossing.length).toBeGreaterThan(0);
		const { container } = render(
			<LogicCard chart="fxeth" verdict={verdictOf('fxeth', groups)} crossing={crossing} />,
		);
		const pills = container.querySelectorAll('[data-slot="data-gap-pill"]');
		expect(pills).toHaveLength(crossing.filter((group) => group.gaps.length > 0).length);
		expect(pills.length).toBe(1);
		expect(pills[0]?.getAttribute('title')).toBe(NOTE);
	});
});
