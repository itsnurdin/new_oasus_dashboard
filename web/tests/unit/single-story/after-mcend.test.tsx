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
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

afterEach(cleanup);

/**
 * D40: rows of an MC id that follow its first MCEND row stay in the trading day the MC started. The shape is the
 * live fxeth MC 9b6b902a after the OA-INC-21 hardcode (MCEND at 17 Oct 06:55, rows of the same MC_id until 09:37).
 */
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
const ROWS: PipelineRow[] = [
	rowOf('a1', '2026-10-16 08:38:00', '9b6b902a'),
	rowOf('a2', '2026-10-16 09:43:00', '9b6b902a'),
	rowOf('a3', '2026-10-16 16:50:00', '9b6b902a'),
	rowOf('a4', '2026-10-17 06:49:00', '9b6b902a'),
	rowOf('a5', '2026-10-17 06:55:00', '9b6b902a', 'MCEND'),
	rowOf('a6', '2026-10-17 06:55:00', '9b6b902a', 'MCEND'),
	rowOf('a7', '2026-10-17 07:36:00', '9b6b902a', '3'),
	rowOf('a8', '2026-10-17 09:37:00', '9b6b902a', '3'),
	rowOf('b1', '2026-10-17 11:37:00', '31470553'),
	rowOf('b2', '2026-10-17 12:10:00', '31470553', 'MCEND'),
];
const D1516 = { from: '2026-10-16', to: '2026-10-16' };
const D1617 = { from: '2026-10-17', to: '2026-10-17' };
const BOTH = { from: '2026-10-16', to: '2026-10-17' };
const viewOf = (range: { from: string; to: string }) =>
	buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), range);
const SPAN = '2026-10-16 08:38 ET -> 2026-10-17 09:37 ET, MCEND 2026-10-17 06:55 ET';

describe('pipeline view: every row of the MC id belongs to the start day', () => {
	it('trading day 15-16 lists all 8 rows of the MC (3 own, 5 tail) and nothing of the next MC', () => {
		const view = viewOf(D1516);
		expect(view.map((entry) => [entry.row.id, entry.kind])).toEqual([
			['a1', ''],
			['a2', ''],
			['a3', ''],
			['a4', 'tail'],
			['a5', 'tail'],
			['a6', 'tail'],
			['a7', 'tail'],
			['a8', 'tail'],
		]);
	});

	it('trading day 16-17 lists those rows only as carry, then the next MC as own rows (no own row of 9b6b902a)', () => {
		const view = viewOf(D1617);
		expect(view.map((entry) => [entry.row.id, entry.kind])).toEqual([
			['a4', 'carry'],
			['a5', 'carry'],
			['a6', 'carry'],
			['a7', 'carry'],
			['a8', 'carry'],
			['b1', ''],
			['b2', ''],
		]);
	});

	it('the range 15-17 lists every physical row once: 8 + 2, the 5 late rows as tail', () => {
		const view = viewOf(BOTH);
		expect(view).toHaveLength(ROWS.length);
		expect(new Set(view.map((entry) => entry.index)).size).toBe(ROWS.length);
		expect(view.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
		expect(view.filter((entry) => entry.kind === 'tail')).toHaveLength(5);
		expect(view[6]?.ref).toBe('fxeth · 15-16 Oct · 2026-10-17 07:36 ET · tail of MC 9b6b902a');
	});

	it('the group carries the MCEND minute (end) and the last row of the MC (last); it is not running', () => {
		const [group, next] = groupByMc(viewOf(D1516));
		expect(group).toMatchObject({
			mcId: '9b6b902a',
			start: '2026-10-16 08:38:00',
			end: '2026-10-17 06:55:00',
			last: '2026-10-17 09:37:00',
			running: false,
			closure: null,
			tail: 5,
			carry: 0,
		});
		expect(group?.rows).toHaveLength(8);
		expect(next).toBeUndefined();
		const [carried, own] = groupByMc(viewOf(D1617));
		expect(carried).toMatchObject({
			mcId: '9b6b902a',
			ordinal: 1,
			carry: 5,
			tail: 0,
			last: '2026-10-17 09:37:00',
		});
		expect(own).toMatchObject({
			mcId: '31470553',
			ordinal: 2,
			carry: 0,
			end: '2026-10-17 12:10:00',
			last: '2026-10-17 12:10:00',
		});
	});

	it('the trading day result counts the MC as crossing 17:00 in both views', () => {
		expect(verdictOf('fxeth', groupByMc(viewOf(D1516))).crossing).toBe(1);
		expect(verdictOf('fxeth', groupByMc(viewOf(D1617))).crossing).toBe(1);
	});
});

describe('McSection and LogicCard: the span reads first row -> last row, the MCEND minute stays visible', () => {
	it('the card header shows the last row and "MCEND <minute>", with a title naming the MCEND row', () => {
		const view = viewOf(D1516);
		const groups = groupByMc(view);
		const { container } = render(
			<McSection chart="fxeth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
		);
		const span = container.querySelector('[data-slot="mc-span"]') as HTMLElement;
		expect(span.textContent).toBe(SPAN);
		expect(span.getAttribute('title')).toBe(
			'fxeth · 16-17 Oct · MCEND row 2026-10-17 06:55 ET; rows of the same MC_id follow it until 2026-10-17 09:37 ET and stay in the trading day the MC started',
		);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('a regular MC keeps the plain MCEND clock and no title', () => {
		const regular = buildPipelineView(
			'fxeth',
			[
				rowOf('r1', '2026-10-15 10:00:00', 'r'),
				rowOf('r2', '2026-10-15 12:00:00', 'r', 'MCEND'),
			],
			input,
			createPrezoneIndex([]),
			{ from: '2026-10-15', to: '2026-10-15' },
		);
		const { container } = render(
			<McSection chart="fxeth" groups={groupByMc(regular)} columns={COLUMNS} rowCount={2} />,
		);
		const span = container.querySelector('[data-slot="mc-span"]') as HTMLElement;
		expect(span.textContent).toBe('2026-10-15 10:00 ET -> 2026-10-15 12:00 ET');
		expect(span.hasAttribute('title')).toBe(false);
	});

	it('the crossing list of the trading day result shows the same span', () => {
		const groups = groupByMc(viewOf(D1516));
		const { container } = render(
			<LogicCard verdict={verdictOf('fxeth', groups)} crossing={groups} />,
		);
		expect(container.textContent).toContain(SPAN);
	});
});
