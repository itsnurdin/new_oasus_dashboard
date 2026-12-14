// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { TspTable } from '@/app/(dashboard)/tsp-log/_components/tsp-table';
import {
	buildTspLogData,
	flatLogItems,
	groupedLogItems,
	groupTspRows,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

const box = { width: 900, height: 700 };
const saved = HTMLElement.prototype.getBoundingClientRect;
beforeAll(() => {
	HTMLElement.prototype.getBoundingClientRect = () =>
		({ ...box, top: 0, left: 0, right: box.width, bottom: box.height, x: 0, y: 0 }) as DOMRect;
	for (const [key, value] of [
		['offsetHeight', box.height],
		['offsetWidth', box.width],
	] as const)
		Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
});
afterAll(() => {
	HTMLElement.prototype.getBoundingClientRect = saved;
});
afterEach(cleanup);

/** D39 on the TSP Log: the MC group header of an MC that spans a candle hole shows ONE `data gap` pill. */
const rowOf = (
	chart: string,
	n: number,
	time: string,
	mcId: string,
	extra: Record<string, string> = {},
): PipelineRow => ({
	id: `${chart}#${n}`,
	cells: { time, MC_id: mcId, MR: '1', action: '-2ndC', ...extra },
});
const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] };
const FXETH: PipelineRow[] = [
	rowOf('fxeth', 0, '2026-10-16 08:38:00', '9b6b902a'),
	rowOf('fxeth', 1, '2026-10-16 16:50:00', '9b6b902a'),
	rowOf('fxeth', 2, '2026-10-17 06:55:00', '9b6b902a', { MR: 'MCEND' }),
	rowOf('fxeth', 3, '2026-10-17 07:36:00', '9b6b902a', { MR: '3' }),
	rowOf('fxeth', 4, '2026-10-17 09:37:00', '9b6b902a', { MR: '3' }),
	rowOf('fxeth', 5, '2026-10-17 10:00:00', '11111111'),
];
const RANGE = { from: '2026-10-16', to: '2026-10-17' };
/** A non-eGVA tSP holder of the chart opens at each of the two trading days' first row, so every row is inside a window. */
const holder = (chart: string, id: number, clock: string): SstPoint => ({
	id,
	chart: chart as SstPoint['chart'],
	timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
	status: '#tSP-1',
	pips: null,
	aqNum: null,
	storyAction: 'x',
});
const build = (byChart: Record<string, PipelineRow[]>, chart = 'fxeth') =>
	buildTspLogData({ ...EMPTY, ...byChart } as never, createPrezoneIndex([]), RANGE, [
		holder(chart, 1, '2026-10-16 08:38'),
		holder(chart, 2, '2026-10-17 06:55'),
	]);
const COLUMNS = ['time', 'MC_id', 'MR', 'action'];

describe('TSP Log: gaps of an MC', () => {
	it('puts the hole on the rows and the group of the MC that spans it only', () => {
		const data = build({ fxeth: FXETH });
		const groups = groupTspRows(data.rows);
		expect(groups.map((group) => [group.mcId, group.gaps.length])).toEqual([
			['9b6b902a', 1],
			['11111111', 0],
		]);
		expect(data.rows.filter((row) => row.mcGaps.length > 0)).toHaveLength(5);
		expect(data.rows).toHaveLength(6);
		expect(data.pipelineRowCount).toBe(6);
	});

	it('other charts are unaffected by the same rows', () => {
		const peth = FXETH.map((row) => ({ ...row, id: row.id.replace('fxeth', 'peth') }));
		const groups = groupTspRows(build({ peth }, 'peth').rows);
		expect(groups.every((group) => group.gaps.length === 0)).toBe(true);
	});
});

describe('TspTable: group header pill', () => {
	function renderGrouped(rows: PipelineRow[]) {
		const groups = groupTspRows(build({ fxeth: rows }).rows);
		return render(
			<TspTable
				items={groupedLogItems(
					groups,
					new Set(),
					groups.flatMap((group) => group.rows),
					'asc',
				)}
				columns={COLUMNS}
				rowHeight={36}
				label="Transactions"
				onToggleGroup={() => undefined}
				empty={<p>No data</p>}
			/>,
		);
	}

	it('shows one pill on the affected group header, with the D39 note', async () => {
		const { container } = renderGrouped(FXETH);
		await screen.findAllByText('MC 9b6b902a');
		const pills = container.querySelectorAll<HTMLElement>('[data-slot="data-gap-pill"]');
		expect(pills).toHaveLength(1);
		const pill = pills[0] as HTMLElement;
		expect(pill.firstChild?.textContent).toBe('data gap');
		const title = pill.getAttribute('title') ?? '';
		expect(title).toContain(
			'display rule D39: candle data of fxeth is missing from 2026-10-16 17:00 to 2026-10-17 06:33 ET (814 minutes, fx_history_boundary_hole); this MC spans the gap, so its length and end are an artefact of the archive, not market behaviour.',
		);
		// the note ends at the last row of the MC like the card header (rows of the id follow the 06:55 MCEND until 09:37)
		expect(title).toContain('fxeth · 15-16 Oct · 2026-10-16 08:38 ET -> 2026-10-17 09:37 ET');
		expect(pill.querySelector('.sr-only')?.textContent).toBe(` (${title})`);
		expect(pill.closest('button')).not.toBeNull();
	});

	it('the flat list has no pill', async () => {
		const data = build({ fxeth: FXETH });
		const { container } = render(
			<TspTable
				items={flatLogItems(data.rows, 'asc')}
				columns={COLUMNS}
				rowHeight={36}
				label="Transactions"
				onToggleGroup={() => undefined}
				empty={<p>No data</p>}
			/>,
		);
		await screen.findAllByText('08:38');
		expect(container.querySelectorAll('[data-slot="data-gap-pill"]')).toHaveLength(0);
	});
});
