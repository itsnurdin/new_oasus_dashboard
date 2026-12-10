import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	carryPointerParts,
	carryPointersOf,
	carryPointerTitle,
	groupByMc,
	type PipelineInput,
	splitCarry,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

/**
 * D41 amendment (review R3): a chart-day whose clock window holds rows of the previous day's MC (hidden since D41, they
 * are listed on the owner day) says so in one muted line, and its verdict no longer reads "cuts cleanly".
 */
const rowOf = (index: number, cells: Record<string, string>): PipelineRow => ({
	id: `fxeth#${index}`,
	cells: { time: '', MC_id: '', MR: '', action: '', EntryType: '', ExitType: '', ...cells },
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: row.cells.action ?? '',
	entryType: row.cells.EntryType ?? '',
	exitType: row.cells.ExitType ?? '',
});
// the whole 17 Oct window is the tail of MC 9b6b902a (started 16 Oct 08:38): the day lists no row of its own.
const ROWS = [
	rowOf(0, { time: '2026-10-16 08:38:00', MC_id: '9b6b902a' }),
	rowOf(1, { time: '2026-10-16 16:50:00', MC_id: '9b6b902a' }),
	rowOf(2, { time: '2026-10-16 18:30:00', MC_id: '9b6b902a' }),
	rowOf(3, { time: '2026-10-17 06:55:00', MC_id: '9b6b902a', MR: 'MCEND', ExitType: 'x' }),
];
const NEXT = { from: '2026-10-17', to: '2026-10-17' };
const listed = (range: { from: string; to: string }) =>
	buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), range, { carry: 'list' });

describe('splitCarry: the rows of the page and the carry rows it does not list', () => {
	it('shown = the default (hide) view, hidden = the carry rows; nothing is lost between them', () => {
		const { shown, hidden } = splitCarry(listed(NEXT));
		expect(shown).toEqual(
			buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), NEXT),
		);
		expect(shown).toHaveLength(0);
		expect(hidden.map((entry) => entry.row.id)).toEqual(['fxeth#2', 'fxeth#3']);
		expect(shown.length + hidden.length).toBe(listed(NEXT).length);
	});
});

describe('carryPointersOf / carryPointerParts / carryPointerTitle', () => {
	const pointers = carryPointersOf(splitCarry(listed(NEXT)).hidden);

	it('one pointer per MC: the id, the row count, the owner day and the first and last row', () => {
		expect(pointers).toEqual([
			{
				mcId: '9b6b902a',
				count: 2,
				ownerDay: '2026-10-16',
				start: '2026-10-16 08:38:00',
				first: '2026-10-16 18:30:00',
				last: '2026-10-17 06:55:00',
			},
		]);
	});

	it('the line text is the agreed sentence, the owner day label at its end', () => {
		const parts = carryPointerParts(pointers[0] as (typeof pointers)[number]);
		expect(parts.lead + parts.label).toBe(
			'2 rows of MC 9b6b902a (started 15-16 Oct) fall in this clock window, listed under 15-16 Oct',
		);
		expect(parts.day).toBe('2026-10-16');
	});

	it('the title names the chart, the trading day, the clock window, the rows and the start', () => {
		expect(
			carryPointerTitle(
				'fxeth',
				'17-18 Oct · clock window 2026-10-16 17:00 ET -> 2026-10-17 17:00 ET',
				pointers[0] as (typeof pointers)[number],
			),
		).toBe(
			'fxeth · 17-18 Oct · clock window 2026-10-16 17:00 ET -> 2026-10-17 17:00 ET · MC 9b6b902a started 2026-10-16 08:38 ET; rows 2026-10-16 18:30 ET .. 2026-10-17 06:55 ET are listed under 15-16 Oct (2026-10-16)',
		);
	});

	it('P3: a row listed on its fallback day names that day, and the line still says when the MC started', () => {
		// lone dense MC of 2 days (hourly rows from 15 Sep 00:00): the 17 Sep 00:00 row is listed on 16 Sep, not on 15 Sep.
		const mc = Array.from({ length: 49 }, (_, hour) =>
			rowOf(hour, {
				time: `2026-09-${String(15 + Math.floor(hour / 24)).padStart(2, '0')} ${String(hour % 24).padStart(2, '0')}:00:00`,
				MC_id: 'm',
				MR: hour === 48 ? 'MCEND' : '',
			}),
		);
		const view = buildPipelineView(
			'fxeth',
			mc,
			input,
			createPrezoneIndex([]),
			{ from: '2026-09-17', to: '2026-09-17' },
			{ carry: 'list' },
		);
		const listedByFallback = splitCarry(view).hidden.filter(
			(entry) => entry.fallbackDay !== null,
		);
		expect(listedByFallback.map((entry) => entry.input.time)).toEqual(['2026-09-17 00:00:00']);
		const pointer = carryPointersOf(splitCarry(view).hidden).find(
			(entry) => entry.ownerDay === '2026-09-16',
		);
		expect(pointer).toMatchObject({ mcId: 'm', count: 1, start: '2026-09-15 00:00:00' });
		const parts = carryPointerParts(pointer as NonNullable<typeof pointer>);
		expect(parts.lead + parts.label).toBe(
			'1 row of MC m (started 14-15 Sep) fall in this clock window, listed under 15-16 Sep',
		);
		expect(parts.day).toBe('2026-09-16');
	});

	it('a day without carry rows has no pointer', () => {
		expect(
			carryPointersOf(splitCarry(listed({ from: '2026-10-16', to: '2026-10-16' })).hidden),
		).toEqual([]);
	});
});

describe('verdictOf with carried MCs', () => {
	const empty = groupByMc(splitCarry(listed(NEXT)).shown);

	it('does not say "cuts cleanly" when the previous day MC runs into the window', () => {
		expect(verdictOf('fxeth', empty, 1).text).toBe(
			'fxeth: no MC of this range crosses 17:00 ET, 1 MC from the day before runs into its window',
		);
		expect(verdictOf('fxeth', empty, 3).text).toContain('3 MC from the day before');
	});

	it('still says it without carried MCs, and an own crossing MC keeps its sentence', () => {
		expect(verdictOf('fxeth', empty).text).toBe('fxeth cuts cleanly at 17:00 ET in this range');
		const own = groupByMc(
			buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), {
				from: '2026-10-16',
				to: '2026-10-16',
			}),
		);
		expect(verdictOf('fxeth', own, 2).text).toBe('1 MC cross 17:00 ET in this range');
	});
});
