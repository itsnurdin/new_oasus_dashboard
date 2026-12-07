import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	groupByMc,
	mcGroupTitle,
	type PipelineInput,
	rowCountText,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { createPrezoneIndex } from '@/lib/prezone-grey';

const read = (row: PipelineInput) => row;
const NO_INDEX = createPrezoneIndex([]);
const row = (time: string, mcId: string, extra: Partial<PipelineInput> = {}): PipelineInput => ({
	time,
	mcId,
	mr: '',
	action: '',
	entryType: '',
	exitType: '',
	...extra,
});
const close = (time: string, mcId: string) =>
	row(time, mcId, { mr: 'MCEND', exitType: 'BA(c)-MCEND' });
const DAY = { from: '2026-09-08', to: '2026-09-08' };
const view = (rows: PipelineInput[], range = DAY) =>
	buildPipelineView('peth', rows, read, NO_INDEX, range);

describe('rowCountText: one plural helper for every row count', () => {
	it.each([
		[0, '0 rows'],
		[1, '1 row'],
		[2, '2 rows'],
		[1234, '1234 rows'],
	])('%i -> %s', (count, text) => {
		expect(rowCountText(count)).toBe(text);
	});
});

describe('buildPipelineView: same-minute adoption of a row without MC_id', () => {
	const rows = [
		row('2026-09-08 02:00:00', 'aaaa'),
		row('2026-09-08 04:00:00', ''),
		close('2026-09-08 04:00:00', 'aaaa'),
	];

	it('lists the row inside its MC group, right before the MCEND row, with no fallback group', () => {
		const groups = groupByMc(view(rows));
		expect(groups.map((group) => group.mcId)).toEqual(['aaaa']);
		expect(groups[0]?.rows.map((entry) => entry.input.mr)).toEqual(['', '', 'MCEND']);
		expect(groups[0]?.adopted).toBe(1);
	});

	it('keeps the stored values: mcId stays empty, MR is not copied, groupId and adopted say what happened', () => {
		const adopted = view(rows)[1];
		expect(adopted).toMatchObject({ mcId: '', groupId: 'aaaa', adopted: true });
		expect(adopted?.input).toEqual(rows[1]);
		expect(adopted?.input.mr).toBe('');
		expect(adopted?.mcEnd).toBe('2026-09-08 04:00:00');
	});

	it('writes the adoption into the context ref (title, aria-label, data-ref)', () => {
		const adopted = view(rows)[1];
		expect(adopted?.ref).toBe(
			'peth · 7-8 Sep · 2026-09-08 04:00 ET · MC_id empty, listed with MC aaaa',
		);
		expect(view(rows)[0]?.ref).toBe('peth · 7-8 Sep · 2026-09-08 02:00 ET');
	});

	it('does not change the MCEND detection: the first MCEND row still ends the MC', () => {
		const result = view(rows);
		expect(result.map((entry) => entry.mcEnd)).toEqual([
			'2026-09-08 04:00:00',
			'2026-09-08 04:00:00',
			'2026-09-08 04:00:00',
		]);
		expect(groupByMc(result)[0]?.running).toBe(false);
	});

	it('counts the row in the group (header N rows +1) and in no other count', () => {
		const groups = groupByMc(view(rows));
		expect(groups[0]?.rows).toHaveLength(3);
		expect(verdictOf('peth', groups).crossing).toBe(0);
		expect(groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(view(rows).length);
	});

	it('leaves the input rows untouched (no mutation)', () => {
		const frozen = rows.map((entry) => Object.freeze({ ...entry }));
		expect(() => view(frozen)).not.toThrow();
		expect(rows[1]?.mcId).toBe('');
	});
});

describe('buildPipelineView: rows that stay in the fallback group', () => {
	it('a row of another minute is not adopted', () => {
		const groups = groupByMc(
			view([
				row('2026-09-08 02:00:00', 'aaaa'),
				row('2026-09-08 03:59:00', ''),
				close('2026-09-08 04:00:00', 'aaaa'),
			]),
		);
		expect(groups.map((group) => group.mcId)).toEqual(['aaaa', '']);
		expect(mcGroupTitle(groups[1] as (typeof groups)[number])).toBe('No MC id');
		expect(groups[1]?.adopted).toBe(0);
	});

	it('a minute with two distinct ids is ambiguous: not adopted', () => {
		const groups = groupByMc(
			view([
				row('2026-09-08 02:00:00', 'aaaa'),
				row('2026-09-08 04:00:00', ''),
				close('2026-09-08 04:00:00', 'aaaa'),
				row('2026-09-08 04:00:00', 'bbbb'),
			]),
		);
		expect(groups.map((group) => group.mcId)).toEqual(['aaaa', '', 'bbbb']);
	});

	it('the last-candle flush row (no MC row in its minute) stays, with its own title', () => {
		const groups = groupByMc(
			view([
				close('2026-09-08 03:00:00', 'aaaa'),
				row('2026-09-08 04:59:00', '', { tpPdLtime: '' }),
			]),
		);
		const fallback = groups.find((group) => group.mcId === '');
		expect(fallback?.rows).toHaveLength(1);
		expect(fallback?.key).toBe('none');
		expect(mcGroupTitle(fallback as NonNullable<typeof fallback>)).toBe('No MC id');
		expect(fallback?.rows[0]).toMatchObject({ adopted: false, groupId: '' });
	});

	it('pbtc 28 Sep 11:16: the owner is the same-minute MCEND (5012cb07), not the MC of the row above', () => {
		const rows = [
			row('2026-09-28 09:00:00', '5012cb07'),
			close('2026-09-28 10:58:00', 'b82d57b2'),
			row('2026-09-28 11:16:00', ''),
			close('2026-09-28 11:16:00', '5012cb07'),
		];
		const groups = groupByMc(
			buildPipelineView('pbtc', rows, read, NO_INDEX, {
				from: '2026-09-27',
				to: '2026-09-28',
			}),
		);
		const owner = groups.find((group) => group.mcId === '5012cb07');
		expect(owner?.rows.map((entry) => entry.input.time.slice(11, 16))).toEqual([
			'09:00',
			'11:16',
			'11:16',
		]);
		expect(groups.some((group) => group.mcId === '')).toBe(false);
	});
});

describe('buildPipelineView: adoption feeds the day rule and the TpPdLtime carry', () => {
	const rows = [
		row('2026-09-08 16:00:00', 'aaaa'),
		row('2026-09-08 18:30:00', ''),
		close('2026-09-08 18:30:00', 'aaaa'),
	];

	it('the start day lists the adopted row as tail, the next day as carry, inside the MC group', () => {
		const first = groupByMc(view(rows));
		expect(first[0]?.rows.map((entry) => entry.kind)).toEqual(['', 'tail', 'tail']);
		expect(first[0]?.tail).toBe(2);
		const next = groupByMc(view(rows, { from: '2026-09-09', to: '2026-09-09' }));
		expect(next.map((group) => group.mcId)).toEqual(['aaaa']);
		expect(next[0]?.rows.map((entry) => entry.kind)).toEqual(['carry', 'carry']);
		expect(next[0]?.carry).toBe(2);
		expect(verdictOf('peth', next).crossing).toBe(1);
	});

	it('the adopted row takes the latest TpPdLtime of its MC, so it is not grey', () => {
		const tp = { tpPdLtime: '2026-09-08 17:10:00' };
		const tpRows = [
			row('2026-09-08 17:20:00', 'aaaa', tp),
			row('2026-09-08 18:30:00', ''),
			close('2026-09-08 18:30:00', 'aaaa'),
		];
		const result = view(tpRows, { from: '2026-09-09', to: '2026-09-09' });
		expect(result.map((entry) => entry.grey)).toEqual([false, false, false]);
		const plain = buildPipelineView(
			'peth',
			tpRows.map((entry) => ({ ...entry, exitType: '' })),
			read,
			NO_INDEX,
			{ from: '2026-09-09', to: '2026-09-09' },
		);
		expect(plain.map((entry) => entry.grey)).toEqual([false, true, false]);
	});
});

describe('buildPipelineView: adoption can be switched off (TSP Log keeps its own counts)', () => {
	it('adopt false keeps the stored ids as ownership input', () => {
		const rows = [
			row('2026-09-08 02:00:00', 'aaaa'),
			row('2026-09-08 04:00:00', ''),
			close('2026-09-08 04:00:00', 'aaaa'),
		];
		const result = buildPipelineView('peth', rows, read, NO_INDEX, DAY, { adopt: false });
		expect(result.map((entry) => entry.adopted)).toEqual([false, false, false]);
		expect(groupByMc(result).map((group) => group.mcId)).toEqual(['aaaa', '']);
	});
});
