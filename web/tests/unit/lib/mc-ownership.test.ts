import { describe, expect, it } from 'vitest';
import { CHART_IDS } from '@/config/charts';
import { assignMcOwnership, type McRowInput, rowsInRange } from '@/lib/mc-ownership';
import { hasFixtures, pipelineRows } from './oracle-fixtures';

const read = (row: McRowInput) => row;
const row = (time: string, mcId: string, mr = '1'): McRowInput => ({ time, mcId, mr });

describe('assignMcOwnership: window day, owner day, MC start and end', () => {
	it('uses the nominal 17:00 cut for rows without an MC (16:59:59 vs 17:00:00)', () => {
		const owned = assignMcOwnership(
			[row('2026-09-01 16:59:59', ''), row('2026-09-01 17:00:00', '')],
			read,
		);
		expect(owned.map((entry) => [entry.windowDay, entry.ownerDay])).toEqual([
			['2026-09-01', '2026-09-01'],
			['2026-09-02', '2026-09-02'],
		]);
		expect(owned.every((entry) => entry.mcStart === null && entry.mcEnd === null)).toBe(true);
	});

	it('keeps a running MC in the day it started until its first MCEND', () => {
		const owned = assignMcOwnership(
			[
				row('2026-09-01 15:27:00', 'a'),
				row('2026-09-01 17:04:00', 'a'),
				row('2026-09-01 20:11:00', 'a', 'MCEND'),
				row('2026-09-01 20:11:00', 'a', 'MCEND'),
				row('2026-09-01 21:00:00', 'b'),
			],
			read,
		);
		expect(owned.map((entry) => entry.ownerDay)).toEqual([
			'2026-09-01',
			'2026-09-01',
			'2026-09-01',
			'2026-09-01',
			'2026-09-02',
		]);
		expect(owned[1]).toMatchObject({
			windowDay: '2026-09-02',
			mcStart: '2026-09-01 15:27:00',
			mcEnd: '2026-09-01 20:11:00',
		});
	});

	it('an MC without MCEND keeps every later row in its start day', () => {
		const owned = assignMcOwnership(
			[row('2026-09-01 16:00:00', 'a'), row('2026-09-03 09:00:00', 'a')],
			read,
		);
		expect(owned.map((entry) => entry.ownerDay)).toEqual(['2026-09-01', '2026-09-01']);
		expect(owned[1]?.mcEnd).toBeNull();
	});

	it('after the first MCEND the next rows of the chart follow the window day', () => {
		const owned = assignMcOwnership(
			[
				row('2026-09-01 16:00:00', 'a'),
				row('2026-09-01 18:00:00', 'a', 'MCEND'),
				row('2026-09-01 18:05:00', 'c'),
			],
			read,
		);
		expect(owned[2]).toMatchObject({ windowDay: '2026-09-02', ownerDay: '2026-09-02' });
	});

	it('sorts by time (stable) and never drops a row', () => {
		const input = [row('2026-09-01 10:00:00', ''), row('2026-09-01 09:00:00', '')];
		const owned = assignMcOwnership(input, read);
		expect(owned).toHaveLength(2);
		expect(owned.map((entry) => entry.row.time)).toEqual([
			'2026-09-01 09:00:00',
			'2026-09-01 10:00:00',
		]);
	});

	it('keeps a row with an unparseable time (day null) instead of dropping it', () => {
		const owned = assignMcOwnership([row('garbage', '')], read);
		expect(owned).toHaveLength(1);
		expect(owned[0]).toMatchObject({ windowDay: null, ownerDay: null });
		expect(rowsInRange(owned, { from: '2026-09-01', to: '2026-09-01' })).toHaveLength(1);
	});
});

describe('rowsInRange: each physical row once per range, listed only in the range of its owner day (D41)', () => {
	const rows = [
		row('2026-09-01 16:00:00', 'a'),
		row('2026-09-01 18:00:00', 'a'),
		row('2026-09-01 19:00:00', 'a', 'MCEND'),
		row('2026-09-01 19:30:00', ''),
	];
	const owned = assignMcOwnership(rows, read);
	const kinds = (from: string, to: string) =>
		rowsInRange(owned, { from, to }).map((entry) => entry.kind);

	it('owner day view tags the rows past 17:00 as tail', () => {
		expect(kinds('2026-09-01', '2026-09-01')).toEqual(['', 'tail', 'tail']);
	});

	it('the next day lists only its own row: the rows of the MC from the day before stay on their owner day (D41)', () => {
		expect(kinds('2026-09-02', '2026-09-02')).toEqual(['']);
	});

	it('a row of an MC from the previous day is listed once, on its owner day, as tail', () => {
		const all = [1, 2].map((day) =>
			rowsInRange(owned, { from: `2026-09-0${day}`, to: `2026-09-0${day}` }).map(
				(entry) => entry.owned.index,
			),
		);
		expect(all).toEqual([[0, 1, 2], [3]]);
		expect(all.flat().sort()).toEqual([0, 1, 2, 3]);
	});

	it('an MC fully inside its day is unchanged: own rows only, no tail, no carry', () => {
		const inside = assignMcOwnership(
			[
				row('2026-09-01 09:00:00', 'a'),
				row('2026-09-01 12:00:00', 'a', 'MCEND'),
				row('2026-09-01 13:00:00', 'b'),
			],
			read,
		);
		for (const carry of ['hide', 'list'] as const)
			expect(
				rowsInRange(inside, { from: '2026-09-01', to: '2026-09-01' }, { carry }).map(
					(entry) => entry.kind,
				),
			).toEqual(['', '', '']);
		expect(rowsInRange(inside, { from: '2026-09-02', to: '2026-09-02' })).toEqual([]);
	});

	it('the explicit option carry list keeps the pre-D41 listing (rows tagged carry on the next day)', () => {
		expect(
			rowsInRange(owned, { from: '2026-09-02', to: '2026-09-02' }, { carry: 'list' }).map(
				(entry) => entry.kind,
			),
		).toEqual(['carry', 'carry', '']);
		expect(
			rowsInRange(owned, { from: '2026-09-01', to: '2026-09-01' }, { carry: 'list' }).map(
				(entry) => entry.kind,
			),
		).toEqual(['', 'tail', 'tail']);
	});

	it('a range holding both days lists every row once, as tail never carry', () => {
		const result = rowsInRange(owned, { from: '2026-09-01', to: '2026-09-02' });
		expect(result).toHaveLength(rows.length);
		expect(new Set(result.map((entry) => entry.owned.index)).size).toBe(rows.length);
		expect(result.map((entry) => entry.kind)).toEqual(['', 'tail', 'tail', '']);
	});

	it('a day outside the MC lists nothing', () => {
		expect(kinds('2026-08-30', '2026-08-31')).toEqual([]);
	});
});

describe('assignMcOwnership: a row without MC_id is adopted by its same-minute MCEND row', () => {
	const close = (time: string, mcId: string): McRowInput => ({
		time,
		mcId,
		mr: 'MCEND',
		exitType: 'BA(c)-MCEND',
	});
	const rows = [
		row('2026-09-01 16:00:00', 'a'),
		row('2026-09-01 18:30:00', '', ''),
		close('2026-09-01 18:30:00', 'a'),
		row('2026-09-01 19:00:00', '', ''),
	];
	const owned = assignMcOwnership(rows, read);

	it('gives the placeholder the effective id and the MC day rule (tail), and flags it adopted', () => {
		expect(owned[1]).toMatchObject({ mcId: 'a', adopted: true, ownerDay: '2026-09-01' });
		expect(owned[1]?.windowDay).toBe('2026-09-02');
		expect(owned[1]?.mcStart).toBe('2026-09-01 16:00:00');
		expect(owned.map((entry) => entry.adopted)).toEqual([false, true, false, false]);
	});

	it('keeps the placeholder directly before its MCEND row (data order)', () => {
		expect(owned.map((entry) => entry.index)).toEqual([0, 1, 2, 3]);
		expect(owned[2]?.row.mr).toBe('MCEND');
	});

	it('never lets the placeholder become the MCEND: the end is the MCEND row itself', () => {
		expect(owned[1]?.mcEnd).toBe('2026-09-01 18:30:00');
		expect(owned[2]?.mcEnd).toBe('2026-09-01 18:30:00');
	});

	it('leaves an id-less row of another minute as it was (window day, no MC)', () => {
		expect(owned[3]).toMatchObject({ mcId: '', adopted: false, mcStart: null, mcEnd: null });
		expect(owned[3]?.ownerDay).toBe('2026-09-02');
	});

	it('lists the placeholder as tail of the start day only, not again on the next day (D41)', () => {
		const kinds = (day: string) =>
			rowsInRange(owned, { from: day, to: day }).map((entry) => entry.kind);
		expect(kinds('2026-09-01')).toEqual(['', 'tail', 'tail']);
		expect(kinds('2026-09-02')).toEqual(['']);
	});

	it('does nothing without an exitType (callers that do not pass one keep the old ownership)', () => {
		const plain = assignMcOwnership(
			[row('2026-09-01 18:30:00', '', ''), row('2026-09-01 18:30:00', 'a', 'MCEND')],
			read,
		);
		expect(plain.map((entry) => [entry.mcId, entry.adopted])).toEqual([
			['', false],
			['a', false],
		]);
	});

	it('does not touch the input rows', () => {
		const frozen = Object.freeze(rows.map((entry) => Object.freeze({ ...entry })));
		expect(() => assignMcOwnership(frozen, read)).not.toThrow();
		expect(rows[1]?.mcId).toBe('');
	});
});

describe('assignMcOwnership: rows of an MC id after its first MCEND stay in the start day (D40)', () => {
	// fxeth 9b6b902a shape: the MCEND row sits at 06:55, rows of the same MC_id follow until 09:37, then the next MC.
	const shape = [
		row('2026-10-16 08:38:00', 'a'),
		row('2026-10-16 16:50:00', 'a'),
		row('2026-10-17 06:49:00', 'a'),
		row('2026-10-17 06:55:00', 'a', 'MCEND'),
		row('2026-10-17 06:55:00', 'a', 'MCEND'),
		row('2026-10-17 07:36:00', 'a', '3'),
		row('2026-10-17 09:37:00', 'a', '3'),
		row('2026-10-17 11:37:00', 'b'),
	];
	const owned = assignMcOwnership(shape, read);
	const kinds = (day: string) =>
		rowsInRange(owned, { from: day, to: day }).map((entry) => entry.kind);

	it('keeps every row of the id in the start day, also the rows after the MCEND', () => {
		expect(owned.map((entry) => entry.ownerDay)).toEqual([
			'2026-10-16',
			'2026-10-16',
			'2026-10-16',
			'2026-10-16',
			'2026-10-16',
			'2026-10-16',
			'2026-10-16',
			'2026-10-17',
		]);
		expect(owned[5]).toMatchObject({ windowDay: '2026-10-17', ownerDay: '2026-10-16' });
	});

	it('mcEnd stays the first MCEND minute; mcLast is the last row of the id', () => {
		for (const entry of owned.slice(0, 7)) {
			expect(entry.mcEnd).toBe('2026-10-17 06:55:00');
			expect(entry.mcLast).toBe('2026-10-17 09:37:00');
		}
		expect(owned[7]).toMatchObject({ mcEnd: null, mcLast: '2026-10-17 11:37:00' });
	});

	it('lists them as own / tail on the start day and NOT on the next day: that day holds only the next MC (D41)', () => {
		expect(kinds('2026-10-16')).toEqual(['', '', 'tail', 'tail', 'tail', 'tail', 'tail']);
		expect(kinds('2026-10-17')).toEqual(['']);
		expect(
			rowsInRange(owned, { from: '2026-10-17', to: '2026-10-17' }, { carry: 'list' }).map(
				(entry) => entry.kind,
			),
		).toEqual(['carry', 'carry', 'carry', 'carry', 'carry', '']);
	});

	it('a range holding both days lists every physical row once, none as own of the second day', () => {
		const result = rowsInRange(owned, { from: '2026-10-16', to: '2026-10-17' });
		expect(result).toHaveLength(shape.length);
		expect(new Set(result.map((entry) => entry.owned.index)).size).toBe(shape.length);
		expect(result.map((entry) => entry.kind)).toEqual([
			'',
			'',
			'tail',
			'tail',
			'tail',
			'tail',
			'tail',
			'',
		]);
	});

	it('mcLastNonEnd is the last row that is not an MCEND row: after the MCEND minute here, before it for a regular MC', () => {
		for (const entry of owned.slice(0, 7))
			expect(entry.mcLastNonEnd).toBe('2026-10-17 09:37:00');
		const regular = assignMcOwnership(
			[
				row('2026-09-01 16:00:00', 'a'),
				row('2026-09-01 18:00:00', 'a', 'MCEND'),
				row('2026-09-01 18:20:00', 'a', 'MCEND'),
			],
			read,
		);
		expect(regular.map((entry) => [entry.mcLast, entry.mcLastNonEnd])).toEqual([
			['2026-09-01 18:20:00', '2026-09-01 16:00:00'],
			['2026-09-01 18:20:00', '2026-09-01 16:00:00'],
			['2026-09-01 18:20:00', '2026-09-01 16:00:00'],
		]);
		const only = assignMcOwnership([row('2026-09-01 18:00:00', 'z', 'MCEND')], read);
		expect(only[0]).toMatchObject({ mcLast: '2026-09-01 18:00:00', mcLastNonEnd: null });
		expect(
			assignMcOwnership([row('2026-09-01 18:00:00', '')], read)[0]?.mcLastNonEnd,
		).toBeNull();
	});

	it('a regular MC is unchanged: rows up to its MCEND stay, the next MC starts its own day', () => {
		const regular = assignMcOwnership(
			[
				row('2026-09-01 16:00:00', 'a'),
				row('2026-09-01 18:00:00', 'a', 'MCEND'),
				row('2026-09-01 18:05:00', 'c'),
			],
			read,
		);
		expect(regular.map((entry) => entry.ownerDay)).toEqual([
			'2026-09-01',
			'2026-09-01',
			'2026-09-02',
		]);
		expect(regular.map((entry) => entry.mcLast)).toEqual([
			'2026-09-01 18:00:00',
			'2026-09-01 18:00:00',
			'2026-09-01 18:05:00',
		]);
	});

	it('a row without an MC id after the MCEND still follows the window day (not adopted, other minute)', () => {
		const mixed = assignMcOwnership(
			[
				row('2026-09-01 16:00:00', 'a'),
				row('2026-09-01 18:00:00', 'a', 'MCEND'),
				row('2026-09-01 18:30:00', '', ''),
			],
			read,
		);
		expect(mixed[2]).toMatchObject({ mcId: '', ownerDay: '2026-09-02', mcLast: null });
	});

	it('an MC without MCEND keeps every later row in its start day, mcEnd null, mcLast its last row', () => {
		const running = assignMcOwnership(
			[row('2026-09-01 16:00:00', 'a'), row('2026-09-03 09:00:00', 'a')],
			read,
		);
		expect(running.map((entry) => [entry.ownerDay, entry.mcEnd, entry.mcLast])).toEqual([
			['2026-09-01', null, '2026-09-03 09:00:00'],
			['2026-09-01', null, '2026-09-03 09:00:00'],
		]);
	});

	it('an adopted same-minute row keeps the MC day rule (mcLast = the MCEND minute)', () => {
		const adopted = assignMcOwnership(
			[
				row('2026-09-01 16:00:00', 'a'),
				{ time: '2026-09-01 18:30:00', mcId: '', mr: '', exitType: '' },
				{ time: '2026-09-01 18:30:00', mcId: 'a', mr: 'MCEND', exitType: 'BA(c)-MCEND' },
			],
			read,
		);
		expect(adopted[1]).toMatchObject({ mcId: 'a', adopted: true, ownerDay: '2026-09-01' });
		expect(adopted.map((entry) => entry.mcLast)).toEqual([
			'2026-09-01 18:30:00',
			'2026-09-01 18:30:00',
			'2026-09-01 18:30:00',
		]);
	});
});

describe.skipIf(!hasFixtures)('oracle: Sept 2026 pipeline fixtures', () => {
	const owned = pipelineRows('peth').map((entry) => entry);
	const peth = assignMcOwnership(owned, (entry) => ({
		time: entry.time,
		mcId: entry.MC_id,
		mr: entry.MR,
	}));
	const view = (from: string, to = from) => rowsInRange(peth, { from, to });

	it('total pipeline rows over six charts = 11,266 (none lost)', () => {
		const total = CHART_IDS.reduce((sum, chart) => {
			const rows = assignMcOwnership(pipelineRows(chart), (entry) => ({
				time: entry.time,
				mcId: entry.MC_id,
				mr: entry.MR,
			}));
			return sum + rowsInRange(rows, { from: '2026-08-01', to: '2026-10-31' }).length;
		}, 0);
		expect(total).toBe(11266);
	});

	it('MC d95ad096 started 2026-09-01 15:27 and ends (first MCEND) at 20:11', () => {
		const mc = peth.filter((entry) => entry.row.MC_id === 'd95ad096');
		expect(mc[0]?.mcStart).toBe('2026-09-01 15:27:00');
		expect(mc[0]?.mcEnd).toBe('2026-09-01 20:11:00');
		expect(new Set(mc.map((entry) => entry.ownerDay))).toEqual(new Set(['2026-09-01']));
	});

	it('peth 2026-09-01: 55 rows, 26 of them tail of d95ad096', () => {
		const rows = view('2026-09-01');
		expect(rows).toHaveLength(55);
		const tail = rows.filter((entry) => entry.kind === 'tail');
		expect(tail).toHaveLength(26);
		expect(new Set(tail.map((entry) => entry.owned.row.MC_id))).toEqual(new Set(['d95ad096']));
	});

	it('peth 2026-09-02: 45 rows (71 before D41), the 26 carry rows of d95ad096 stay on 09-01', () => {
		const rows = view('2026-09-02');
		expect(rows).toHaveLength(45);
		expect(rows.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
		expect(rows.some((entry) => entry.owned.row.MC_id === 'd95ad096')).toBe(false);
		const old = rowsInRange(peth, { from: '2026-09-02', to: '2026-09-02' }, { carry: 'list' });
		expect(old).toHaveLength(71);
		expect(old.filter((entry) => entry.kind === 'carry')).toHaveLength(26);
	});

	it('peth 2026-09-08: 47 rows, no tail or carry', () => {
		const rows = view('2026-09-08');
		expect(rows).toHaveLength(47);
		expect(rows.every((entry) => entry.kind === '')).toBe(true);
	});

	it('range 09-01..09-02 lists the 26 MC rows once, as tail, with no carry', () => {
		const rows = view('2026-09-01', '2026-09-02');
		expect(rows.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
		expect(rows.filter((entry) => entry.kind === 'tail')).toHaveLength(26);
		expect(new Set(rows.map((entry) => entry.owned.index)).size).toBe(rows.length);
		expect(rows).toHaveLength(55 + 71 - 26);
	});
});

describe('assignMcOwnership: a placeholder before a non-MCEND close (BA(c)-3) does not end the MC', () => {
	const rows: McRowInput[] = [
		{ time: '2026-10-15 07:04:00', mcId: 'a', mr: '1' },
		{ time: '2026-10-15 12:16:00', mcId: '', mr: '', exitType: '' },
		{ time: '2026-10-15 12:16:00', mcId: 'a', mr: '3', exitType: 'BA(c)-3' },
		{ time: '2026-10-15 12:40:00', mcId: 'a', mr: '3' },
	];
	const owned = assignMcOwnership(rows, read);

	it('adopts the placeholder but leaves the MC without an end', () => {
		expect(owned[1]).toMatchObject({ mcId: 'a', adopted: true });
		expect(owned.map((entry) => entry.mcEnd)).toEqual([null, null, null, null]);
	});

	it('keeps the later rows of the MC on its start day', () => {
		expect(owned[3]?.ownerDay).toBe(owned[0]?.ownerDay);
	});
});

describe('D45: the owner day of an MC is the trading day of its TpPdL (min of first row and earliest TpPdLtime)', () => {
	// fxeth 2cf66c58 shape: the previous MC ended 27 Oct 16:17, TpPdL formed 16:47 (trading day 26-27), first row 17:12.
	const tp = '2026-10-27 16:47:00';
	const rows: McRowInput[] = [
		{ time: '2026-10-27 16:17:00', mcId: 'prev', mr: 'MCEND' },
		{ time: '2026-10-27 17:12:00', mcId: 'm', mr: '1', tpPdLtime: tp },
		{ time: '2026-10-27 17:30:00', mcId: 'm', mr: '1', tpPdLtime: '' },
		{ time: '2026-10-28 01:10:00', mcId: 'm', mr: 'MCEND', tpPdLtime: tp },
		{ time: '2026-10-28 02:00:00', mcId: 'next', mr: '1' },
	];
	const owned = assignMcOwnership(rows, read);
	const of = (mcId: string) => owned.filter((entry) => entry.mcId === mcId);

	it('owns every row of the MC on the TpPdL trading day; mcStart stays the first row', () => {
		expect(of('m').map((entry) => [entry.windowDay, entry.ownerDay])).toEqual([
			['2026-10-28', '2026-10-27'],
			['2026-10-28', '2026-10-27'],
			['2026-10-28', '2026-10-27'],
		]);
		expect(of('m')[0]).toMatchObject({ ownerStart: tp, mcStart: '2026-10-27 17:12:00' });
	});

	it('lists the rows as tail on the TpPdL day and hides them (carry) on the first-row day', () => {
		const onOwner = rowsInRange(owned, { from: '2026-10-27', to: '2026-10-27' });
		expect(
			onOwner.filter((entry) => entry.owned.mcId === 'm').map((entry) => entry.kind),
		).toEqual(['tail', 'tail', 'tail']);
		const later = rowsInRange(owned, { from: '2026-10-28', to: '2026-10-28' });
		expect(later.map((entry) => entry.owned.mcId)).toEqual(['next']);
		const listed = rowsInRange(
			owned,
			{ from: '2026-10-28', to: '2026-10-28' },
			{ carry: 'list' },
		);
		expect(
			listed.filter((entry) => entry.owned.mcId === 'm').map((entry) => entry.kind),
		).toEqual(['carry', 'carry', 'carry']);
	});

	it('keeps the first-row owner day with { ownerStart: "first-row" } (the Set Story owner day, D44)', () => {
		const firstRow = assignMcOwnership(rows, read, { ownerStart: 'first-row' });
		expect(
			firstRow.filter((entry) => entry.mcId === 'm').map((entry) => entry.ownerDay),
		).toEqual(['2026-10-28', '2026-10-28', '2026-10-28']);
		expect(firstRow.find((entry) => entry.mcId === 'm')?.ownerStart).toBe(
			'2026-10-27 17:12:00',
		);
	});

	it('an MC without TpPdLtime keeps its first row; a TpPdLtime after the first row never moves the start later', () => {
		const other = assignMcOwnership(
			[
				{ time: '2026-10-27 17:12:00', mcId: 'a', mr: '1' },
				{
					time: '2026-10-27 18:00:00',
					mcId: 'b',
					mr: '1',
					tpPdLtime: '2026-10-27 19:00:00',
				},
				{ time: '2026-10-27 20:00:00', mcId: 'b', mr: '1', tpPdLtime: 'not a time' },
			],
			read,
		);
		expect(other.map((entry) => [entry.ownerStart, entry.ownerDay])).toEqual([
			['2026-10-27 17:12:00', '2026-10-28'],
			['2026-10-27 18:00:00', '2026-10-28'],
			['2026-10-27 18:00:00', '2026-10-28'],
		]);
	});

	it('takes the earliest TpPdLtime of the MC, also from a later row', () => {
		const later = assignMcOwnership(
			[
				{ time: '2026-09-23 17:05:00', mcId: 'x', mr: '1' },
				{
					time: '2026-09-23 17:20:00',
					mcId: 'x',
					mr: '1',
					tpPdLtime: '2026-09-23 16:31:00',
				},
			],
			read,
		);
		expect(later.map((entry) => entry.ownerDay)).toEqual(['2026-09-23', '2026-09-23']);
	});

	it('a TpPdL dated before the first loaded row of the chart is not seen (virtual first row outside the loaded span)', () => {
		// fxeth ca2d34dc shape: TpPdL Fri 2 Oct 14:52; the Monday page loads from Sat 3 Oct and sees Sunday rows only.
		const sunday = [
			{ time: '2026-10-04 17:01:00', mcId: 'w', mr: '1', tpPdLtime: '2026-10-02 14:52:00' },
			{
				time: '2026-10-04 21:14:00',
				mcId: 'w',
				mr: 'MCEND',
				tpPdLtime: '2026-10-02 14:52:00',
			},
		];
		expect(
			assignMcOwnership(sunday, read).map((entry) => [entry.ownerStart, entry.ownerDay]),
		).toEqual([
			['2026-10-04 17:01:00', '2026-10-05'],
			['2026-10-04 17:01:00', '2026-10-05'],
		]);
		const withFriday = assignMcOwnership(
			[{ time: '2026-10-02 10:00:00', mcId: 'before', mr: 'MCEND' }, ...sunday],
			read,
		);
		expect(
			withFriday.filter((entry) => entry.mcId === 'w').map((entry) => entry.ownerDay),
		).toEqual(['2026-10-02', '2026-10-02']);
	});

	it('council C1: a TpPdLtime that only a row on a later date than the first row carries is ignored', () => {
		const late = assignMcOwnership(
			[
				{ time: '2026-10-08 18:00:00', mcId: 'm', mr: '1' },
				{ time: '2026-10-09 10:00:00', mcId: 'm', mr: '1' },
				{
					time: '2026-10-10 10:00:00',
					mcId: 'm',
					mr: '1',
					tpPdLtime: '2026-10-08 16:00:00',
				},
				{ time: '2026-10-11 10:00:00', mcId: 'm', mr: 'MCEND' },
			],
			read,
		);
		expect(late.map((entry) => [entry.ownerStart, entry.ownerDay])).toEqual(
			late.map(() => ['2026-10-08 18:00:00', '2026-10-09']),
		);
		// The same TpPdLtime on a row of the first row's date is read (the D45 rule).
		const early = assignMcOwnership(
			[
				{ time: '2026-10-08 18:00:00', mcId: 'm', mr: '1' },
				{
					time: '2026-10-08 19:00:00',
					mcId: 'm',
					mr: '1',
					tpPdLtime: '2026-10-08 16:00:00',
				},
				{ time: '2026-10-11 10:00:00', mcId: 'm', mr: 'MCEND' },
			],
			read,
		);
		expect(early.map((entry) => entry.ownerDay)).toEqual([
			'2026-10-08',
			'2026-10-08',
			'2026-10-08',
		]);
	});
});
