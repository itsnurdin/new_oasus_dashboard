import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	carryPointerParts,
	carryPointersOf,
	groupByMc,
	mcSpanText,
	mcSpanTitle,
	type PipelineInput,
	splitCarry,
	withDateRows,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { pipelineTag } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';

/**
 * D45 (operator 2026-12-11, fxeth MC-1 of image 41): the MC starts at its TpPdL. fxeth 2cf66c58 shape: the previous MC
 * ended 27 Oct 16:17 ET, the TpPdL formed 16:47 (trading day 26-27 Oct), the first row is 17:12, the cMCE 28 Oct 01:10.
 */
const read = (row: PipelineInput) => row;
const row = (time: string, mcId: string, mr = '1', extra: Partial<PipelineInput> = {}) => ({
	time,
	mcId,
	mr,
	action: '',
	entryType: '',
	exitType: '',
	...extra,
});
const TP = '2026-10-27 16:47:00';
const ROWS = [
	row('2026-10-27 16:17:00', 'prev', 'MCEND', { exitType: 'cMCE' }),
	row('2026-10-27 17:12:00', 'm', '1', { tpPdLtime: TP }),
	row('2026-10-27 18:16:00', 'm', '1', { tpPdLtime: '' }),
	row('2026-10-28 01:10:00', 'm', 'MCEND', { exitType: 'cMCE', tpPdLtime: TP }),
	row('2026-10-28 02:00:00', 'next', '1'),
];
// The chart's first Prezone detection of 27-28 Oct is 18:16 (image 41): only the rows before it were noPZ on 27-28.
const INDEX = createPrezoneIndex([
	{ chart: 'fxeth', timestamp: '2026-10-27T18:16:00+00:00', detectionZone: 'Prezone' },
]);
const view = (day: string, carry: 'hide' | 'list' = 'hide') =>
	buildPipelineView('fxeth', ROWS, read, INDEX, { from: day, to: day }, { carry });

describe('D45: Single Story lists an MC on the trading day of its TpPdL', () => {
	it('26-27 Oct lists every row of the MC as tail; the Prezone-clock rows read "tail · noPZ", the 01:10 row "tail · Postzone"', () => {
		const rows = view('2026-10-27').filter((entry) => entry.groupId === 'm');
		expect(rows.map((entry) => entry.kind)).toEqual(['tail', 'tail', 'tail']);
		expect(
			rows.map((entry) =>
				pipelineTag(entry.kind, entry.grey, entry.input.time, { compact: true }),
			),
		).toEqual(['tail · noPZ', 'tail · noPZ', 'tail · Postzone']);
		expect(rows[0]?.ref).toBe('fxeth · 26-27 Oct · 2026-10-27 17:12 ET · tail of MC m');
	});

	it('27-28 Oct does not list the MC again; its pointer names the TpPdL day and the TpPdL as the start', () => {
		expect(view('2026-10-28').map((entry) => entry.groupId)).toEqual(['next']);
		const { hidden } = splitCarry(view('2026-10-28', 'list'));
		const pointers = carryPointersOf(hidden);
		expect(pointers).toEqual([
			{
				mcId: 'm',
				count: 3,
				ownerDay: '2026-10-27',
				start: TP,
				first: '2026-10-27 17:12:00',
				last: '2026-10-28 01:10:00',
			},
		]);
		expect(carryPointerParts(pointers[0] as (typeof pointers)[number]).lead).toBe(
			'3 rows of MC m (started 26-27 Oct) fall in this clock window, listed under ',
		);
	});

	it('the card span reads TpPdL -> cMCE; the first detection row stays in the title', () => {
		const [mc] = groupByMc(view('2026-10-27')).filter((group) => group.mcId === 'm');
		expect(mc).toMatchObject({ start: TP, firstRow: '2026-10-27 17:12:00' });
		if (!mc) throw new Error('no MC group');
		expect(mcSpanText(mc)).toBe('2026-10-27 16:47 ET -> 2026-10-28 01:10 ET');
		expect(mcSpanTitle('fxeth', mc)).toBe(
			'fxeth · 26-27 Oct · MC m: TpPdL 2026-10-27 16:47 ET (TpPdLtime), first row 2026-10-27 17:12 ET -> 2026-10-28 01:10 ET',
		);
	});

	it('an MC without TpPdLtime keeps its first row as the start and has no start note', () => {
		const [mc] = groupByMc(view('2026-10-28')).filter((group) => group.mcId === 'next');
		expect(mc).toMatchObject({ start: '2026-10-28 02:00:00', firstRow: '2026-10-28 02:00:00' });
		if (!mc) throw new Error('no MC group');
		expect(mcSpanText(mc)).toBe('2026-10-28 02:00 ET -> still running');
		expect(mcSpanTitle('fxeth', mc)).toBeUndefined();
	});
});

describe('D46: Single Story date rows', () => {
	it('prints the full ET date before the first row and whenever the calendar date changes', () => {
		const rows = view('2026-10-27').filter((entry) => entry.groupId === 'm');
		expect(
			withDateRows(rows).map((entry) =>
				entry.kind === 'sep' ? entry.label : entry.row.input.time,
			),
		).toEqual([
			'Tue 27 Oct 2026 ET',
			'2026-10-27 17:12:00',
			'2026-10-27 18:16:00',
			'Wed 28 Oct 2026 ET',
			'2026-10-28 01:10:00',
		]);
	});

	it('an unparseable time gets no date row of its own and is never dropped', () => {
		const rows = buildPipelineView(
			'fxeth',
			[row('2026-10-28 02:00:00', 'x'), row('garbage', 'x')],
			read,
			INDEX,
			{ from: '2026-10-28', to: '2026-10-28' },
		);
		expect(withDateRows(rows).map((entry) => entry.kind)).toEqual(['sep', 'row', 'row']);
	});
});
