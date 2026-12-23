// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LogicCard } from '@/app/(dashboard)/single-story/_components/logic-card';
import { McSection } from '@/app/(dashboard)/single-story/_components/mc-section';
import {
	buildPipelineView,
	carryPointersOf,
	groupByMc,
	type PipelineInput,
	pointerContextOf,
	splitCarry,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

afterEach(cleanup);

/** Zone 2 on the Single Story components: the tag clock, the pointer link and the rule text follow the zone. */
const rowOf = (id: string, time: string, mcId: string, mr = ''): PipelineRow => ({
	id,
	cells: { time, MC_id: mcId, MR: mr, ExitType: '', action: '', TpPdLtime: '' },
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
const NEXT = { from: '2026-10-17', to: '2026-10-17' };

function page(zone: string | undefined, rows: PipelineRow[]) {
	const { shown, hidden } = splitCarry(
		buildPipelineView('peth', rows, input, createPrezoneIndex([]), NEXT, {
			carry: 'list',
			zone,
		}),
	);
	return render(
		<McSection
			chart="peth"
			groups={groupByMc(shown)}
			columns={['time', 'MR', 'MC_id']}
			rowCount={shown.length}
			pointers={carryPointersOf(hidden)}
			pointerContext={pointerContextOf({ start: NEXT.from, end: NEXT.to }, zone)}
			zone={zone}
		/>,
	);
}

describe('McSection tag column follows the zone clock', () => {
	// A Prezone entry first, so the 02:00 row is not "not in Prezone yet": it then reads its clock half.
	const ROWS = [
		rowOf('a', '2026-10-16 23:30:00', 'mc-z', ''),
		rowOf('b', '2026-10-17 02:00:00', 'mc-z', ''),
		rowOf('c', '2026-10-17 08:00:00', 'mc-z', 'MCEND'),
	];
	const tagsOf = (container: HTMLElement) =>
		[...container.querySelectorAll('[data-slot="pipeline-row"]')].map(
			(tr) => tr.querySelector('td')?.textContent,
		);

	it('Zone 1: 08:00 is Postzone', () => {
		const { container } = page(undefined, ROWS);
		expect(tagsOf(container).at(-1)).toBe('Postzone');
	});
	it('Zone 2: 02:00 is still Prezone (23:00-06:59), 08:00 Postzone; the row refs name the zone', () => {
		const { container } = page('Zone 2', [
			{ ...ROWS[0], cells: { ...ROWS[0].cells, TpPdLtime: '2026-10-16 23:10:00' } },
			ROWS[1],
			ROWS[2],
		]);
		const tags = tagsOf(container);
		expect(tags[1]).toBe('Prezone');
		expect(tags[2]).toBe('Postzone');
		const refs = [...container.querySelectorAll('[data-slot="pipeline-row"]')].map((tr) =>
			tr.getAttribute('data-ref'),
		);
		expect(refs[0]).toBe('peth · 16-17 Oct · 2026-10-16 23:30 ET · Zone 2');
	});
});

describe('McSection carry pointer in Zone 2', () => {
	const ROWS = [
		rowOf('a', '2026-10-16 08:38:00', 'mc-z'),
		rowOf('b', '2026-10-17 02:00:00', 'mc-z'),
		rowOf('c', '2026-10-17 06:55:00', 'mc-z', 'MCEND'),
	];

	it('names the 23:00 clock window and links the owner day with the zone', () => {
		const { container } = page('Zone 2', ROWS);
		const line = container.querySelector('[data-slot="carry-pointer"]') as HTMLElement;
		expect(line.getAttribute('title')).toContain('2026-10-16 23:00 ET -> 2026-10-17 23:00 ET'); // D-56
		const link = line.querySelector('a') as HTMLAnchorElement;
		expect(link.getAttribute('href')).toBe(
			'/single-story/peth?start=2026-10-16&end=2026-10-16&zone=Zone+2',
		);
	});

	it('Zone 1 keeps the link without a zone', () => {
		const { container } = page(undefined, ROWS);
		const link = container.querySelector('[data-slot="carry-pointer"] a') as HTMLAnchorElement;
		expect(link.getAttribute('href')).toBe(
			'/single-story/peth?start=2026-10-16&end=2026-10-16',
		);
	});
});

describe('LogicCard rule text', () => {
	const verdict = verdictOf('peth', [], 0);
	it('Zone 1 (default) shows the Zone 1 rule, Zone 2 its own clock', () => {
		const one = render(<LogicCard chart="peth" verdict={verdict} crossing={[]} />);
		expect(one.container.textContent).toContain('A trading day starts at 17:00 ET');
		one.unmount();
		const two = render(
			<LogicCard chart="peth" verdict={verdict} crossing={[]} zone="Zone 2" />,
		);
		expect(two.container.textContent).toContain('A trading day starts at 23:00 ET');
		expect(two.container.textContent).not.toContain('A trading day starts at 17:00 ET');
	});
});
