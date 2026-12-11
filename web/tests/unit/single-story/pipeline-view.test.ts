import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	groupByMc,
	mcGroupTitle,
	type PipelineInput,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { chartOfSstPair, hasFixtures, pipelineRows, septSstRows } from '../lib/oracle-fixtures';

const read = (row: PipelineInput) => row;
const row = (time: string, mcId: string, mr = '', extra: Partial<PipelineInput> = {}) => ({
	time,
	mcId,
	mr,
	action: '',
	entryType: '',
	exitType: '',
	...extra,
});
const NO_INDEX = createPrezoneIndex([]);

describe('grey of a row without its own TpPdLtime', () => {
	const range = { from: '2026-09-28', to: '2026-09-28' };
	const greyOf = (rows: ReturnType<typeof row>[]) =>
		buildPipelineView('peth', rows, read, NO_INDEX, range).map((entry) => entry.grey);

	it('takes the latest TpPdLtime of the same MC, so a later row of an entered MC is not grey', () => {
		const tp = { tpPdLtime: '2026-09-27 23:37:00' };
		expect(
			greyOf([
				row('2026-09-27 23:58:00', 'mc1', '1', tp),
				row('2026-09-28 00:44:00', 'mc1', '1', { entryType: 'BA(o)-1' }),
				row('2026-09-28 00:46:00', 'mc1', '1', { exitType: 'BA(c)-1' }),
			]),
		).toEqual([false, false, false]);
	});
	it('stays grey when no earlier row of the MC has a Prezone TpPdLtime', () => {
		expect(
			greyOf([
				row('2026-09-27 23:58:00', 'mc1', '1'),
				row('2026-09-28 00:44:00', 'mc1', '1'),
				row('2026-09-28 00:50:00', 'mc2', '1'),
			]),
		).toEqual([true, true, true]);
	});
	it('D45: an MC whose TpPdLtime lies before 17:00 belongs to that earlier day, its Prezone rows read tail + grey there', () => {
		const rows = [
			row('2026-09-27 23:58:00', 'mc1', '1', { tpPdLtime: '2026-09-27 13:46:00' }),
			row('2026-09-28 00:44:00', 'mc1', '1'),
			row('2026-09-28 00:50:00', 'mc2', '1'),
		];
		const earlier = buildPipelineView('peth', rows, read, NO_INDEX, {
			from: '2026-09-27',
			to: '2026-09-27',
		});
		expect(earlier.map((entry) => [entry.groupId, entry.kind, entry.grey])).toEqual([
			['mc1', 'tail', true],
			['mc1', 'tail', true],
		]);
		expect(greyOf(rows)).toEqual([true]);
	});
});

describe('groupByMc', () => {
	it('lists every MC once, ordered by first row, with a fallback group for rows without an MC id', () => {
		const view = buildPipelineView(
			'peth',
			[
				row('2026-09-08 03:00:00', 'bbbb'),
				row('2026-09-08 02:00:00', 'aaaa'),
				row('2026-09-08 02:30:00', ''),
				row('2026-09-08 04:00:00', 'aaaa', 'MCEND'),
			],
			read,
			NO_INDEX,
			{ from: '2026-09-08', to: '2026-09-08' },
		);
		const groups = groupByMc(view);
		expect(groups.map((group) => group.mcId)).toEqual(['aaaa', '', 'bbbb']);
		expect(groups.map((group) => group.rows.length)).toEqual([2, 1, 1]);
		expect(groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(view.length);
		expect(mcGroupTitle(groups[1])).toBe('No MC id');
		expect(mcGroupTitle(groups[0])).toBe('MC-1');
		expect(JSON.stringify(groups)).not.toMatch(/Mother/i);
	});

	it('keeps an unparseable time as a raw row instead of dropping it', () => {
		const view = buildPipelineView(
			'peth',
			[row('not a time', 'aaaa'), row('2026-09-08 02:00:00', 'aaaa')],
			read,
			NO_INDEX,
			{ from: '2026-09-08', to: '2026-09-08' },
		);
		expect(view).toHaveLength(2);
		expect(view.some((entry) => entry.ref.includes('unparsed time'))).toBe(true);
	});
});

describe('verdictOf', () => {
	it('says the day cuts cleanly when no MC crosses 17:00 ET', () => {
		const view = buildPipelineView(
			'peth',
			[row('2026-09-08 02:00:00', 'a', 'MCEND')],
			read,
			NO_INDEX,
			{ from: '2026-09-08', to: '2026-09-08' },
		);
		expect(verdictOf('peth', groupByMc(view))).toEqual({
			crossing: 0,
			text: 'peth cuts cleanly at 17:00 ET in this range',
		});
	});

	it('counts the MCs that cross 17:00 ET (carry and tail rows)', () => {
		const rows = [
			row('2026-09-01 15:27:00', 'm1'),
			row('2026-09-01 18:00:00', 'm1'),
			row('2026-09-02 03:00:00', 'm1', 'MCEND'),
		];
		const view = buildPipelineView('peth', rows, read, NO_INDEX, {
			from: '2026-09-01',
			to: '2026-09-02',
		});
		const verdict = verdictOf('peth', groupByMc(view));
		expect(verdict.crossing).toBe(1);
		expect(verdict.text).toBe('1 MC cross 17:00 ET in this range');
	});
});

describe.skipIf(!hasFixtures)('oracle: Sept 2026 fixtures', () => {
	const index = createPrezoneIndex(
		septSstRows().map((record) => ({
			chart: chartOfSstPair(record.pair),
			timestamp: record.timestamp,
			detectionZone: record.detection_zone,
		})),
	);
	const toInput = (chart: ChartId) =>
		pipelineRows(chart).map(
			(raw): PipelineInput => ({
				time: raw.time,
				mcId: raw.MC_id,
				mr: raw.MR,
				action: raw.action,
				entryType: raw.EntryType,
				exitType: raw.ExitType,
				tpPdLtime: raw.TpPdLtime,
			}),
		);
	const view = (chart: ChartId, day: string) =>
		buildPipelineView(chart, toInput(chart), read, index, { from: day, to: day });

	it.each([
		['2026-09-01', 55, 26],
		['2026-09-02', 45, 0],
		['2026-09-08', 47, 0],
	])('peth %s: %i rows, %i grey', (day, rows, grey) => {
		const result = view('peth', day);
		expect(result).toHaveLength(rows);
		expect(result.filter((entry) => entry.grey)).toHaveLength(grey);
	});

	it('peth 09-01 lists the tail of MC d95ad096; 09-02 does not list it again (D41)', () => {
		const tail = view('peth', '2026-09-01').filter((entry) => entry.kind === 'tail');
		const next = view('peth', '2026-09-02');
		expect(tail).toHaveLength(26);
		expect(new Set(tail.map((entry) => entry.mcId))).toEqual(new Set(['d95ad096']));
		expect(next.some((entry) => entry.mcId === 'd95ad096')).toBe(false);
		expect(next.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
		const crossing = verdictOf('peth', groupByMc(view('peth', '2026-09-01')));
		expect(crossing.crossing).toBeGreaterThanOrEqual(1);
	});

	it.each([
		['2026-09-01', 181, 36],
		['2026-09-02', 195, 0],
		['2026-09-08', 455, 0],
	])('transaction rows of all charts %s: %i rows, %i grey', (day, rows, grey) => {
		const tx = CHART_IDS.flatMap((chart) => view(chart, day)).filter(
			(entry) => entry.input.action || entry.input.entryType || entry.input.exitType,
		);
		expect(tx).toHaveLength(rows);
		expect(tx.filter((entry) => entry.grey)).toHaveLength(grey);
	});

	it('every row of a range sits in exactly one MC group (no cap, nothing dropped)', () => {
		const rows = view('peth', '2026-09-08');
		const groups = groupByMc(rows);
		expect(groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(rows.length);
	});
});
