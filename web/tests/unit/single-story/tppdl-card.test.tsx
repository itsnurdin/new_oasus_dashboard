// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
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

/**
 * D45 + D46 on the page components, fxeth MC 2cf66c58 shape (image 41): TpPdL 27 Oct 16:47 ET, first row 17:12,
 * cMCE 28 Oct 01:10. The card is listed on 26-27 Oct; its span reads TpPdL -> cMCE; date rows split 27 / 28 Oct.
 */
const COLUMNS = ['time', 'MR', 'MC_id', 'TpPdLtime'] as const;
const TP = '2026-10-27 16:47:00';
const rowOf = (id: string, time: string, mr: string, tp = ''): PipelineRow => ({
	id,
	cells: { time, MC_id: '2cf66c58', MR: mr, TpPdLtime: tp, action: '' },
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: '',
	entryType: '',
	exitType: '',
	tpPdLtime: row.cells.TpPdLtime ?? '',
});
const ROWS: PipelineRow[] = [
	rowOf('a1', '2026-10-27 17:12:00', '1', TP),
	rowOf('a2', '2026-10-27 23:30:00', '1'),
	rowOf('a3', '2026-10-28 01:10:00', 'MCEND', TP),
];
const groups = () =>
	groupByMc(
		buildPipelineView('fxeth', ROWS, input, createPrezoneIndex([]), {
			from: '2026-10-27',
			to: '2026-10-27',
		}),
	);

describe('D45: the MC card span reads TpPdL -> cMCE', () => {
	it('shows the TpPdL as the start; the first detection row is in the title and in screen-reader text', () => {
		const { container } = render(
			<McSection chart="fxeth" groups={groups()} columns={COLUMNS} rowCount={3} />,
		);
		const span = container.querySelector('[data-slot="mc-span"]') as HTMLElement;
		expect(span.textContent).toBe('2026-10-27 16:47 ET -> 2026-10-28 01:10 ET');
		expect(span.title).toContain('first row 2026-10-27 17:12 ET');
		expect(container.querySelector('[data-slot="mc-start-note"]')?.textContent).toBe(
			'fxeth · 26-27 Oct · MC 2cf66c58: TpPdL 2026-10-27 16:47 ET (TpPdLtime), first row 2026-10-27 17:12 ET -> 2026-10-28 01:10 ET',
		);
	});

	it('the Trading day result list item reads the same span, and the rule names the TpPdL', () => {
		const list = groups();
		const { container } = render(
			<LogicCard chart="fxeth" verdict={verdictOf('fxeth', list)} crossing={list} />,
		);
		expect(container.querySelector('li')?.textContent).toContain(
			'2026-10-27 16:47 ET -> 2026-10-28 01:10 ET',
		);
		expect(TRADING_DAY_RULE).toContain('starts at its TpPdL');
	});
});

describe('D46: Single Story date rows', () => {
	it('prints "Tue 27 Oct 2026 ET" above the first row and "Wed 28 Oct 2026 ET" where the date changes; rows keep HH:MM and their full ref', () => {
		const { container } = render(
			<McSection chart="fxeth" groups={groups()} columns={COLUMNS} rowCount={3} />,
		);
		const body = [...container.querySelectorAll('tbody tr')].map((tr) =>
			tr.getAttribute('data-slot') === 'pipeline-date-sep'
				? `sep ${tr.textContent}`
				: (tr.getAttribute('title') ?? ''),
		);
		expect(body).toEqual([
			'sep Tue 27 Oct 2026 ET',
			'fxeth · 26-27 Oct · 2026-10-27 17:12 ET · tail of MC 2cf66c58',
			'fxeth · 26-27 Oct · 2026-10-27 23:30 ET · tail of MC 2cf66c58',
			'sep Wed 28 Oct 2026 ET',
			'fxeth · 26-27 Oct · 2026-10-28 01:10 ET · tail of MC 2cf66c58',
		]);
		const th = container.querySelector('[data-slot="pipeline-date-sep"] th');
		const cells = container
			.querySelector('[data-slot="pipeline-row"]')
			?.querySelectorAll('td').length;
		expect(th?.getAttribute('colspan')).toBe(String(cells));
		expect(container.querySelector('time')?.textContent).toBe('17:12');
	});
});
