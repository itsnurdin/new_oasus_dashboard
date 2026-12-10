// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { McSection } from '@/app/(dashboard)/single-story/_components/mc-section';
import {
	buildPipelineView,
	carryPointersOf,
	groupByMc,
	type PipelineInput,
	pointerContextOf,
	splitCarry,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

afterEach(cleanup);

const rowOf = (id: string, time: string, mcId: string, mr = ''): PipelineRow => ({
	id,
	cells: { time, MC_id: mcId, MR: mr, ExitType: '', action: '' },
});
const input = (row: PipelineRow): PipelineInput => ({
	time: row.cells.time ?? '',
	mcId: row.cells.MC_id ?? '',
	mr: row.cells.MR ?? '',
	action: '',
	entryType: '',
	exitType: '',
});
const ROWS = [
	rowOf('a', '2026-10-16 08:38:00', '9b6b902a'),
	rowOf('b', '2026-10-16 18:30:00', '9b6b902a'),
	rowOf('c', '2026-10-17 06:55:00', '9b6b902a', 'MCEND'),
];
const NEXT = { from: '2026-10-17', to: '2026-10-17' };
const page = (rows: PipelineRow[] = ROWS) => {
	const { shown, hidden } = splitCarry(
		buildPipelineView('fxeth', rows, input, createPrezoneIndex([]), NEXT, { carry: 'list' }),
	);
	return render(
		<McSection
			chart="fxeth"
			groups={groupByMc(shown)}
			columns={['time', 'MR', 'MC_id']}
			rowCount={shown.length}
			pointers={carryPointersOf(hidden)}
			pointerContext={pointerContextOf({ start: NEXT.from, end: NEXT.to })}
		/>,
	);
};

describe('McSection: the pointer line of a day whose window holds rows of the previous day MC (D41 R3)', () => {
	it('is shown with "No data for fxeth": the whole window is the tail of the MC from the day before', () => {
		const { container } = page();
		expect(screen.getByText('No data for fxeth')).toBeTruthy();
		const line = container.querySelector('[data-slot="carry-pointer"]') as HTMLElement;
		expect(line.textContent).toBe(
			'2 rows of MC 9b6b902a (started 15-16 Oct) fall in this clock window, listed under 15-16 Oct',
		);
		expect(line.getAttribute('title')).toContain('fxeth · 16-17 Oct · clock window');
		expect(line.getAttribute('title')).toContain('2026-10-16 17:00 ET -> 2026-10-17 17:00 ET');
		expect(line.className).toMatch(/text-muted-foreground/);
		expect(container.innerHTML).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('links the owner day: the same chart, that single trading day', () => {
		const { container } = page();
		const link = container.querySelector('[data-slot="carry-pointer"] a') as HTMLAnchorElement;
		expect(link.textContent).toBe('15-16 Oct');
		expect(link.getAttribute('href')).toBe(
			'/single-story/fxeth?start=2026-10-16&end=2026-10-16',
		);
	});

	it('is absent when the window holds no row of an earlier MC', () => {
		const { container } = render(
			<McSection
				chart="fxeth"
				groups={[]}
				columns={['time']}
				rowCount={0}
				pointers={[]}
				pointerContext=""
			/>,
		);
		expect(container.querySelector('[data-slot="carry-pointer"]')).toBeNull();
		expect(screen.getByText('No data for fxeth')).toBeTruthy();
	});
});
