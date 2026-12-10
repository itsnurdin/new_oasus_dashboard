// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LogicCard, TRADING_DAY_RULE } from '@/app/(dashboard)/single-story/_components/logic-card';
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

const COLUMNS = ['time', 'MR', 'MC_id', 'ExitType'] as const;
const cells = (time: string, mcId: string, mr = '', exitType = ''): PipelineRow['cells'] => ({
	time,
	MC_id: mcId,
	MR: mr,
	ExitType: exitType,
	action: '',
});
const rowOf = (id: string, ...args: Parameters<typeof cells>): PipelineRow => ({
	id,
	cells: cells(...args),
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: row.cells.action ?? '',
	entryType: '',
	exitType: row.cells.ExitType ?? '',
});
const RANGE = { from: '2026-10-02', to: '2026-10-02' };
const ROWS = [
	rowOf('own', '2026-10-02 11:43:00', '9d427b7b', '1'),
	rowOf('placeholder', '2026-10-02 12:10:00', ''),
	rowOf('close', '2026-10-02 12:10:00', '9d427b7b', 'MCEND', 'BA(c)-MCEND'),
];
const renderRows = (rows: PipelineRow[]) => {
	const view = buildPipelineView('peth', rows, input, createPrezoneIndex([]), RANGE);
	return {
		view,
		groups: groupByMc(view),
		...render(
			<McSection
				chart="peth"
				groups={groupByMc(view)}
				columns={COLUMNS}
				rowCount={view.length}
			/>,
		),
	};
};

describe('McSection: an adopted row (MC_id empty, same-minute MCEND)', () => {
	it('sits inside its MC card, in data order, with no No-MC-id card', () => {
		const { container } = renderRows(ROWS);
		const cards = container.querySelectorAll('[data-slot="mc-card"]');
		expect(cards).toHaveLength(1);
		expect(screen.queryByText('No MC id')).toBeNull();
		const ids = Array.from(container.querySelectorAll('[data-slot="pipeline-row"]'), (node) =>
			node.getAttribute('data-ref'),
		);
		expect(ids).toHaveLength(3);
		expect(ids[1]).toContain('MC_id empty, listed with MC 9d427b7b');
		expect(screen.getByText('3 rows')).toBeTruthy();
	});

	it('marks the row twice: data-adopted and a muted "~ <id>" abbr in the MC_id column (D43) with its tooltip and screen-reader text', () => {
		const { container } = renderRows(ROWS);
		const marked = container.querySelectorAll('[data-adopted="true"]');
		expect(marked).toHaveLength(1);
		const cells = Array.from(marked[0]?.querySelectorAll('td') ?? []);
		// Tag, then the twelve pipeline columns: time, crossnum, MR, MC_id, ...
		const mcCell = cells[4] as HTMLElement;
		const abbr = mcCell.querySelector('abbr[data-slot="adopted-marker"]') as HTMLElement;
		expect(abbr.firstChild?.textContent).toBe('~ 9d427b7b');
		const note = 'MC_id empty in the data, listed with MC 9d427b7b · peth · 1-2 Oct · 12:10 ET';
		expect(abbr.getAttribute('title')).toBe(note);
		expect(abbr.querySelector('.sr-only')?.textContent).toBe(` (${note})`);
		expect(abbr.className).toMatch(/text-muted-foreground/);
		// the Tag cell holds the tag text only
		expect(cells[0]?.textContent).toBe('Postzone');
		expect(cells[0]?.querySelector('abbr[data-slot="adopted-marker"]')).toBeNull();
		expect(container.querySelectorAll('[data-slot="adopted-marker"]')).toHaveLength(1);
	});

	it('a row with its own MC_id shows the stored id and no marker in the MC_id cell', () => {
		const { container } = renderRows(ROWS);
		const own = container.querySelector('[data-kind="own"]:not([data-adopted])') as HTMLElement;
		expect(own.querySelectorAll('td')[4]?.textContent).toBe('9d427b7b');
		expect(own.querySelector('[data-slot="adopted-marker"]')).toBeNull();
	});

	it('shows the stored cells as they are: MC_id and MR stay empty on the adopted row', () => {
		const { container } = renderRows(ROWS);
		const row = container.querySelector('[data-adopted="true"]') as HTMLElement;
		const texts = Array.from(row.querySelectorAll('td'), (node) => node.textContent);
		// Tag text only; MC_id shows the muted marker (its sr-only note follows the visible text); MR and the rest stay empty
		expect(texts.slice(0, 4)).toEqual(['Postzone', '12:10', '', '']);
		expect(texts[4]?.startsWith('~ 9d427b7b')).toBe(true);
		expect(texts.slice(5).filter((text) => text !== '' && text !== '—')).toEqual([]);
	});

	it('adds a legend to the card summary, counting the adopted rows', () => {
		const { container } = renderRows(ROWS);
		const summary = container.querySelector('[data-slot="mc-card"] summary') as HTMLElement;
		expect(summary.textContent).toContain(
			'~ (1 row) = MC_id empty in the data, listed with this MC',
		);
	});

	it('uses no raw colour class and no re-casing on the marker', () => {
		const { container } = renderRows(ROWS);
		const abbr = container.querySelector('[data-slot="adopted-marker"]') as HTMLElement;
		// muted on the card (and on the grey tint): the pair is covered by the AA contrast test
		expect(abbr.className).toMatch(/text-muted-foreground/);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('does not mark a card without adopted rows and writes no legend there', () => {
		const { container } = renderRows([ROWS[0] as PipelineRow]);
		expect(container.querySelector('[data-adopted]')).toBeNull();
		expect(container.querySelector('summary')?.textContent).not.toContain('~ =');
	});
});

describe('McSection: the residual No MC id card (no same-minute close row)', () => {
	const flush = [
		rowOf('closed', '2026-10-02 03:00:00', '9d427b7b', 'MCEND', 'BA(c)-MCEND'),
		rowOf('flush', '2026-10-02 04:59:00', ''),
	];

	it('keeps the card, titled "No MC id" with a singular row count and a note that says what it is', () => {
		const { container } = renderRows(flush);
		const cards = container.querySelectorAll('[data-slot="mc-card"]');
		expect(cards).toHaveLength(2);
		const fallback = container.querySelector('[data-mc="none"]') as HTMLElement;
		expect(fallback.querySelector('summary span')?.textContent).toBe('No MC id');
		expect(fallback.querySelector('summary')?.textContent).toContain('1 row');
		expect(fallback.querySelector('summary')?.textContent).not.toContain('1 rows');
		expect(fallback.querySelector('summary')?.textContent).toContain(
			'MC_id empty, no same-minute MC close row to list it with',
		);
		expect(fallback.querySelector('[data-adopted]')).toBeNull();
	});

	it('uses the singular in the section header too', () => {
		const { container } = renderRows([flush[1] as PipelineRow]);
		expect(container.querySelector('h2')?.textContent).toContain('1 row · 1 MC group');
	});
});

describe('LogicCard: the rule text names the adoption', () => {
	it('says that every row of an MC id stays in the day the MC started, also after its MCEND row (D40)', () => {
		expect(TRADING_DAY_RULE).toContain(
			'keeps every row that carries its MC_id in the day it started',
		);
		expect(TRADING_DAY_RULE).toContain('also the rows that follow its first MCEND row');
	});

	it('says that a row is listed only in its own day and never dropped (D41), with no carry tag', () => {
		expect(TRADING_DAY_RULE).toContain(
			'does not list the rows of the MC from the day before again',
		);
		expect(TRADING_DAY_RULE).toContain('a row moves to its own day, it is never dropped');
		expect(TRADING_DAY_RULE).not.toMatch(/tagged carry/);
	});

	it('does not claim more than is true for a range view (D41 amendment 2): a row can sit in two different views, never twice in one', () => {
		expect(TRADING_DAY_RULE).toContain(
			'A view of several days lists a row of an MC that started before its first day on its own clock day (tail) when that view cannot see the MC start; the same row can then appear in two different views, never twice in one.',
		);
		expect(TRADING_DAY_RULE).toContain('Each row appears once per range.');
	});

	it('says that an id-less row of the same minute is listed with the MC of its MCEND row', () => {
		expect(TRADING_DAY_RULE).toContain('MC_id is empty');
		expect(TRADING_DAY_RULE).toContain('shares its minute');
		const groups = renderRows(ROWS).groups;
		const { container } = render(
			<LogicCard chart="peth" verdict={verdictOf('peth', groups)} crossing={[]} />,
		);
		expect(container.textContent).toContain('shares its minute');
	});
});
