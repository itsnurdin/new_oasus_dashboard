import { describe, expect, it } from 'vitest';
import { toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import { sideActionOf } from '@/app/(dashboard)/tsp-log/_lib/inversion';
import {
	buildTspLogData,
	flatLogItems,
	sortTspRows,
	type TspLogRow,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import { pipelineColumnsOf } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

/**
 * D66: the Side (read) column names the ACTION (Open / Close Buy / Short) and the Broker order names the order and the
 * position it opens or closes (Open SHORT (SELL), Open LONG (BUY), Close SHORT (BUY), Close LONG (SELL)). Display only:
 * the times, the pairing and the sides are those of D60. The close direction comes from the ticket (the AO that opened
 * it), not from the AC row's own read side, like the executor (`oasus_trade` intent.py).
 */
const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const NO_PREZONE = createPrezoneIndex([]);
const T = '2026-12-17';
const range = { from: T, to: T };

let nextId = 9000;
function sst(
	clock: string,
	status: string | null,
	storyAction: string | null,
	pips: number | null = null,
): SstPoint {
	return {
		id: nextId++,
		chart: 'peth',
		timestamp: `${T}T${clock}:00+00:00`,
		status,
		pips,
		aqNum: pips,
		storyAction,
	};
}
const row = (index: number, hhmm: string, cells: Partial<Record<string, string>>): PipelineRow => ({
	id: `peth#${index}`,
	cells: { time: `${T} ${hhmm}:00`, MC_id: 'm', MR: '', ...cells },
});
const buildPipe = (peth: PipelineRow[], points: SstPoint[]) =>
	buildTspLogData({ ...EMPTY, peth }, NO_PREZONE, range, points);
const pipe = (data: { readonly rows: readonly TspLogRow[] }) =>
	data.rows.filter((entry) => entry.origin === 'pipeline');
const view = (entry: TspLogRow) => [entry.hhmm, entry.sideAction, entry.brokerOrder];

/** The peth 17 Dec iSP sequence the operator read as 'the short closes only at 06:06'. */
const ispPoints = [
	sst('05:24', '#iSP', 'Inversion-nP-1SP'),
	sst('06:01', 'None', 'InV FrA1-nMR AO'),
	sst('06:02', 'None', 'InV FrA1-nMR AC', -2.5),
	sst('06:02', 'None', 'InV FrA2-nMR AO'),
	sst('06:06', '#dePrio #iSP', 'InV FrA2-nMR AC', -5.6),
];
const ispRows = [
	row(0, '06:01', { EntryType: 'BA(o)-2', AQGTAtype: 'FrA1-nMR AO' }),
	row(1, '06:02', { ExitType: 'BA(c)-2', AQGTAtype: 'FrA1-nMR AC' }),
	row(2, '06:02', { EntryType: 'SA(o)-2', AQGTAtype: 'FrA2-nMR AO' }),
	row(3, '06:06', { ExitType: 'SA(c)-2', AQGTAtype: 'FrA2-nMR AC' }),
];

describe('sideActionOf', () => {
	it.each([
		['Buy', 'open', 'Open Buy'],
		['Buy', 'close', 'Close Buy'],
		['Short', 'open', 'Open Short'],
		['Short', 'close', 'Close Short'],
	] as const)('%s %s -> %s', (side, phase, expected) => {
		expect(sideActionOf(side, phase)).toBe(expected);
	});

	it('a shadow or unknown side keeps its bare text; a side without a phase stays bare; no side is null', () => {
		expect(sideActionOf('Shadow', 'open')).toBe('Shadow');
		expect(sideActionOf('?', 'close')).toBe('?');
		expect(sideActionOf('Buy', null)).toBe('Buy');
		expect(sideActionOf(null, null)).toBeNull();
	});
});

describe('the iSP sequence of peth 17 Dec (operator rules R1-R4)', () => {
	const data = buildPipe(ispRows, ispPoints);

	it('names the action and the position: the short opened at 06:01 visibly closes at 06:02', () => {
		expect(pipe(data).map(view)).toEqual([
			['06:01', 'Open Buy', 'Open SHORT (SELL)'],
			['06:02', 'Close Buy', 'Close SHORT (BUY)'],
			['06:02', 'Open Short', 'Open LONG (BUY)'],
			['06:06', 'Close Short', 'Close LONG (SELL)'],
		]);
	});

	it('keeps the bare side as read (sideRead), so nothing downstream changes', () => {
		expect(pipe(data).map((entry) => entry.sideRead)).toEqual(['Buy', 'Buy', 'Short', 'Short']);
	});

	it('the CSV Side (read) column carries the action text, Broker order the order and position', () => {
		const columns = pipelineColumnsOf([], { variant: 'tsp-log' });
		const csv = toTspLogCsv(columns, flatLogItems(sortTspRows(data.rows, 'asc'), 'asc'));
		const [header, ...lines] = csv.trim().split('\r\n');
		const names = header?.split(',') ?? [];
		const sideAt = names.indexOf('Side (read)');
		const brokerAt = names.findIndex((name) => name.startsWith('Broker order'));
		const hit = lines.filter((line) => line.includes('06:06'));
		expect(hit.map((line) => line.split(',')[sideAt])).toContain('Close Short');
		expect(hit.map((line) => line.split(',')[brokerAt])).toContain('Close LONG (SELL)');
	});
});

describe('tSP rows keep their meaning, only the wording is explicit (R5)', () => {
	it('a Buy opens LONG (BUY) and its close is Close LONG (SELL); a Short opens SHORT (SELL), closed by BUY', () => {
		const data = buildPipe(
			[
				row(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				row(1, '01:40', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
				row(2, '01:41', { EntryType: 'SA(o)-1', AQGTAtype: 'FrA2-nMR AO' }),
				row(3, '01:50', { ExitType: 'SA(c)-1', AQGTAtype: 'FrA2-nMR AC' }),
			],
			[
				sst('01:00', '#tSP-1', 'tSP', 1),
				sst('01:30', 'None', 'FrA1-nMR AO'),
				sst('01:40', 'None', 'FrA1-nMR AC', 1),
				sst('01:41', 'None', 'FrA2-nMR AO'),
				sst('01:50', 'None', 'FrA2-nMR AC', 1),
				sst('03:00', '#dePrio', 'x'),
			],
		);
		expect(pipe(data).map(view)).toEqual([
			['01:30', 'Open Buy', 'Open LONG (BUY)'],
			['01:40', 'Close Buy', 'Close LONG (SELL)'],
			['01:41', 'Open Short', 'Open SHORT (SELL)'],
			['01:50', 'Close Short', 'Close SHORT (BUY)'],
		]);
	});
});

describe('the close direction comes from the ticket, not from the AC row read side', () => {
	it('iSP: an InV AO read Buy opens a SHORT; an AC read Short still closes that SHORT with a BUY', () => {
		const data = buildPipe(
			[
				row(0, '06:01', { EntryType: 'BA(o)-2', AQGTAtype: 'FrA1-nMR AO' }),
				row(1, '06:02', { ExitType: 'SA(c)-2', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				sst('05:24', '#iSP', 'Inversion-nP-1SP'),
				sst('06:01', 'None', 'InV FrA1-nMR AO'),
				sst('06:02', '#dePrio #iSP', 'InV FrA1-nMR AC', -1),
			],
		);
		// The Side column still shows what was read; the Broker order follows the open ticket.
		expect(pipe(data).map(view)).toEqual([
			['06:01', 'Open Buy', 'Open SHORT (SELL)'],
			['06:02', 'Close Short', 'Close SHORT (BUY)'],
		]);
	});

	it('tSP: an AO read Buy opens a LONG; an AC read Short still closes that LONG with a SELL', () => {
		const data = buildPipe(
			[
				row(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				row(1, '01:40', { ExitType: 'SA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				sst('01:00', '#tSP-1', 'tSP', 1),
				sst('01:30', 'None', 'FrA1-nMR AO'),
				sst('01:40', 'None', 'FrA1-nMR AC', 1),
				sst('03:00', '#dePrio', 'x'),
			],
		);
		expect(pipe(data).map(view)).toEqual([
			['01:30', 'Open Buy', 'Open LONG (BUY)'],
			['01:40', 'Close Short', 'Close LONG (SELL)'],
		]);
	});

	it('an AC whose ticket side is unknown falls back to its own read side', () => {
		const data = buildPipe(
			[row(0, '01:40', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' })],
			[sst('01:00', '#tSP-1', 'tSP', 1), sst('01:40', 'None', 'FrA1-nMR AC', 1)],
		);
		// no ticket at all: the machine refuses the AC, so the cell is a reason text, not an order
		expect(pipe(data).map(view)).toEqual([['01:40', 'Close Buy', 'No order (no open ticket)']]);
	});
});
