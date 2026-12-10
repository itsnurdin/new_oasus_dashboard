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
const RANGE = { from: '2026-09-28', to: '2026-09-28' };

function renderCards(rows: PipelineRow[]) {
	const view = buildPipelineView('fxeth', rows, input, createPrezoneIndex([]), RANGE);
	const groups = groupByMc(view);
	const rendered = render(
		<McSection chart="fxeth" groups={groups} columns={COLUMNS} rowCount={view.length} />,
	);
	const spans = Array.from(
		rendered.container.querySelectorAll<HTMLElement>('[data-slot="mc-span"]'),
		(node) => node,
	);
	return { ...rendered, view, groups, spans };
}

const ROWS = [
	rowOf('a1', '2026-09-28 06:14:00', '3d82ee22'),
	rowOf('a2', '2026-09-28 06:29:00', '3d82ee22'),
	rowOf('b1', '2026-09-28 06:35:00', '189bf33e'),
	rowOf('b2', '2026-09-28 11:26:00', '189bf33e', 'MCEND'),
	rowOf('c1', '2026-09-28 15:00:00', '8a8d6f84'),
];

describe('McSection: end label of an MC without MCEND (rule S)', () => {
	it('says closed without MCEND, last row and replaced by for a successor within the window', () => {
		const { spans } = renderCards(ROWS);
		expect(spans.map((node) => node.textContent)).toEqual([
			'2026-09-28 06:14 ET -> closed without MCEND, last row 2026-09-28 06:29 ET, replaced by 189bf33e',
			'2026-09-28 06:35 ET -> 2026-09-28 11:26 ET',
			'2026-09-28 15:00 ET -> still running',
		]);
	});

	it('keeps the neutral text without replaced by when the successor starts beyond the window', () => {
		const { spans } = renderCards([
			rowOf('a1', '2026-09-28 06:14:00', 'old'),
			rowOf('a2', '2026-09-28 06:29:00', 'old'),
			rowOf('b1', '2026-09-28 11:47:00', 'new'),
		]);
		expect(spans[0]?.textContent).toBe(
			'2026-09-28 06:14 ET -> closed without MCEND, last row 2026-09-28 06:29 ET',
		);
		expect(spans[1]?.textContent).toBe('2026-09-28 11:47 ET -> still running');
	});

	it('carries the chart, trading day and the successor in the title; verbatim, no re-casing', () => {
		const { container, spans } = renderCards(ROWS);
		expect(spans[0]?.getAttribute('title')).toBe(
			'fxeth · 27-28 Sep · no MCEND row in the data; last row 2026-09-28 06:29 ET; the next MC 189bf33e starts 2026-09-28 06:35 ET, 6 min later',
		);
		expect(spans[2]?.getAttribute('title')).toBeNull();
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('changes no row count, no carry / tail / grey and no verdict', () => {
		const { view, groups } = renderCards(ROWS);
		expect(view).toHaveLength(5);
		expect(
			groups.map((group) => [group.rows.length, group.carry, group.tail, group.grey]),
		).toEqual([
			[2, 0, 0, 0],
			[2, 0, 0, 0],
			[1, 0, 0, 0],
		]);
		expect(verdictOf('fxeth', groups).crossing).toBe(0);
	});
});

describe('LogicCard: the crossing list uses the same end label', () => {
	it('prints closed without MCEND for an MC that crosses 17:00 ET and has no MCEND', () => {
		const rows = [
			rowOf('a1', '2026-09-28 16:50:00', 'x'),
			rowOf('a2', '2026-09-28 17:30:00', 'x'),
			rowOf('b1', '2026-09-28 17:40:00', 'y'),
		];
		const range = { from: '2026-09-28', to: '2026-09-28' };
		const view = buildPipelineView('fxeth', rows, input, createPrezoneIndex([]), range);
		const groups = groupByMc(view);
		const crossing = groups.filter((group) => group.carry > 0 || group.tail > 0);
		expect(crossing.length).toBeGreaterThan(0);
		const { container } = render(
			<LogicCard chart="fxeth" verdict={verdictOf('fxeth', groups)} crossing={crossing} />,
		);
		expect(container.textContent).toContain(
			'closed without MCEND, last row 2026-09-28 17:30 ET, replaced by y',
		);
		expect(container.textContent).not.toContain('still running');
	});
});
