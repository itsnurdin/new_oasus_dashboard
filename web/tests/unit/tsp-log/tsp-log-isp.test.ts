import { describe, expect, it } from 'vitest';
import { toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import {
	applyTspFilters,
	buildTspLogData,
	dayTotalsOf,
	flatLogItems,
	groupedLogItems,
	groupIspPips,
	groupTspRows,
	sortTspRows,
	type TspLogItem,
	type TspLogRow,
	totalRef,
	tspLogKpis,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { pipelineColumnsOf } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';
import { chartOfSstPair, hasFixtures, pipelineRows } from '../lib/oracle-fixtures';
import { readFixture } from '../set-story/fixtures';
import fxethPipeline from './fixtures/real-pipeline-fxeth-2026-11-24.json';
import nov24 from './fixtures/real-sst-2026-11-24.json';

/**
 * iSP windows, side and broker order of the TSP Log. The broker rule is DECIDED (operator D-51, D60): only a Set Story
 * AO / AC record is an order (any other row shows a dash); no inversion in tSP; in an iSP an `InV` record is sent to
 * the broker as the OPPOSITE of the side read (BA(o) -> SELL, SA(o) -> BUY), and its close closes the ticket that was
 * opened.
 */
const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const NO_PREZONE = createPrezoneIndex([]);
const NO_FILTER = { kind: 'all', q: '', hidden: [] } as const;

interface FixtureSst {
	readonly id: number;
	readonly timestamp: string;
	readonly pair: string;
	readonly story_action: string | null;
	readonly status: string | null;
	readonly pips: number | null;
	readonly aq_num: number | null;
}
const pointsOf = (rows: readonly FixtureSst[]): SstPoint[] =>
	rows.map((entry) => ({
		id: entry.id,
		chart: chartOfSstPair(entry.pair),
		timestamp: entry.timestamp,
		status: entry.status,
		pips: entry.pips,
		aqNum: entry.aq_num,
		storyAction: entry.story_action,
	}));

function cellsRow(
	chart: ChartId,
	index: number,
	cells: Partial<Record<string, string>>,
): PipelineRow {
	return { id: `${chart}#${index}`, cells: { time: '', MC_id: 'm', MR: '', ...cells } };
}

let nextId = 5000;
function sst(
	chart: ChartId,
	clock: string,
	status: string | null,
	pips: number | null = null,
	storyAction: string | null = 'story',
	aqNum: number | null = null,
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips,
		aqNum,
		storyAction,
	};
}

const summary = (row: TspLogRow) => [
	row.hhmm,
	row.windowKind,
	row.inverted,
	row.sideRead,
	row.brokerOrder,
];

describe('real 24 Nov 2026 fxeth iSP day (fixtures: sst 44587-44593 + B rows 05:06, 05:21-05:23)', () => {
	const fxeth: PipelineRow[] = fxethPipeline.rows.map((cells, index) => ({
		id: `fxeth#${index}`,
		cells: { ...cells },
	}));
	const points = pointsOf(nov24.rows as FixtureSst[]);
	const range = { from: '2026-11-24', to: '2026-11-24' };
	const data = buildTspLogData({ ...EMPTY, fxeth }, NO_PREZONE, range, points);
	const isp = data.rows.filter((row) => row.windowKind === 'iSP');

	it('finds the iSP window 05:06-05:23 of fx-ethusd beside the tSP window of poly-ethusd', () => {
		expect(
			data.windows.map((w) => [w.chart, w.kind, w.open.slice(11), w.close.slice(11)]),
		).toEqual([
			['peth', 'tSP', '01:41', '02:08'],
			['fxeth', 'iSP', '05:06', '05:23'],
		]);
		expect(data.anomalies).toEqual([]);
		expect(data.orderAnomalies).toEqual([]);
		// the 4 FrA orders of the peth tSP window have no pipeline row in this fixture (only fxeth rows are recorded)
		expect(data.unjoinedOrders).toBe(4);
	});

	it('lists every pipeline row of the window, side joined by the StoryChar label', () => {
		expect(isp.map(summary)).toEqual([
			// opener minute: the GTA action row has no side; the AQH exit is no order (E2, E8): side as read, a dash.
			['05:06', 'iSP', false, null, null],
			['05:06', 'iSP', false, 'Short', null],
			['05:21', 'iSP', true, 'Short', 'Open LONG (BUY)'],
			['05:22', 'iSP', true, 'Buy', 'Open SHORT (SELL)'],
			['05:22', 'iSP', true, 'Short', 'Close LONG (SELL)'],
			// dePrio minute: a normal GTA entry is no order record (E2): a dash; the InV close is inverted.
			['05:23', 'iSP', false, 'Short', null],
			['05:23', 'iSP', true, 'Buy', 'Close SHORT (BUY)'],
		]);
	});

	it('the broker closes what it opened: SELL open (BA read) is closed by BUY, BUY open by SELL', () => {
		const byClock = (hhmm: string, field: 'entry' | 'exit') =>
			isp.find((row) => row.hhmm === hhmm && row[field] !== '' && row.inverted);
		expect(byClock('05:21', 'entry')?.brokerOrder).toBe('Open LONG (BUY)'); // SA(o)-2 read Short
		expect(byClock('05:22', 'exit')?.brokerOrder).toBe('Close LONG (SELL)'); // SA(c)-2 closes that ticket
		expect(byClock('05:22', 'entry')?.brokerOrder).toBe('Open SHORT (SELL)'); // BA(o)-2 read Buy
		expect(byClock('05:23', 'exit')?.brokerOrder).toBe('Close SHORT (BUY)'); // BA(c)-2 closes that ticket
	});

	it('D75: the Pips of the InV closes are inverted, and Broker pips are the same for orders that trade', () => {
		const shown = isp.map((row) => row.pipsCentis);
		// D62: the 05:06 nP-1SP AQH xPip (7.70) is no FrA record: its row shows a dash and no Broker pips; the two InV
		// FrA ACs (stored 4.10, -1.70) show the opposite sign.
		expect(shown).toEqual([null, null, null, -410, null, 170, null]);
		expect(isp.map((row) => row.brokerPipsCentis)).toEqual([
			null,
			null,
			null,
			-410,
			null,
			170,
			null,
		]);
	});

	it('the Total rows are separate per kind (FrA only, D62): tSP -4.70 as stored, iSP -2.40 inverted (D75)', () => {
		const totals = dayTotalsOf(data.rows);
		expect(
			totals.map((t) => [t.windowKind, t.windows, t.pipsCentis, t.brokerPipsCentis]),
		).toEqual([
			// tSP: FrA1-nMR AC -5.30 + FrA2-nMR AC 0.60 (the 8.40 Blue vGVA xPip no longer counts; was 3.70).
			['tSP', 1, -470, null],
			// iSP: InV FrA ACs stored 4.10 + -1.70 = 2.40, inverted -4.10 + 1.70 = -2.40 (the 7.70 AQH no longer counts).
			['iSP', 1, -240, -240],
		]);
		const kpis = tspLogKpis(data, data.rows, false);
		expect(kpis).toMatchObject({
			windows: 1,
			ispWindows: 1,
			totalPipsCentis: -470,
			ispPipsCentis: -240,
			brokerPipsCentis: -240,
			invertedActions: 4,
			overlapAnomalies: 0,
		});
	});

	it('the ref names the iSP window and says the broker order is the opposite for inverted rows', () => {
		const open = isp.find((row) => row.hhmm === '05:21');
		expect(open?.ref).toContain('iSP window 05:06-05:23 ET');
		expect(open?.ref).toContain('inverted');
		expect(isp[0]?.ref).not.toContain('inverted');
		expect(isp[0]?.windowKey).toBe('fxeth|2026-11-24|2026-11-24 05:06|iSP');
	});

	it('without pipeline rows the InV sst rows show "?" (no side can be joined), never a guess', () => {
		const sstOnly = buildTspLogData(EMPTY, NO_PREZONE, range, points);
		const rows = sstOnly.rows.filter((row) => row.windowKind === 'iSP');
		expect(rows.every((row) => row.origin === 'sst')).toBe(true);
		const inv = rows.filter((row) => row.inverted);
		// R1: the two InV AO records (no pips) are orders too: listed as "?" and counted, nothing hidden.
		expect(inv.map((row) => [row.hhmm, row.sideRead, row.brokerOrder])).toEqual([
			['05:21', '?', '?'],
			['05:22', '?', '?'],
			['05:22', '?', '?'],
			['05:23', '?', '?'],
		]);
		// 4 InV records of the iSP window + 4 FrA orders of the peth tSP window, none has a pipeline row here
		expect(sstOnly.unjoinedOrders).toBe(8);
		const plain = rows.filter((row) => !row.inverted);
		expect(plain.every((row) => row.sideRead === null && row.brokerOrder === null)).toBe(true);
		// the pips (D62, FrA only): stored 4.10 + -1.70 = 2.40 (the 7.70 AQH xPip is no FrA), inverted -2.40 (D75).
		const totals = dayTotalsOf(rows);
		expect(totals[0]).toMatchObject({ pipsCentis: -240, brokerPipsCentis: -240 });
	});

	it('tSP rows keep the order as read and an empty Broker pips: nothing inverted in a tSP', () => {
		const tsp = data.rows.filter((row) => row.windowKind === 'tSP');
		expect(tsp.length).toBeGreaterThan(0);
		expect(tsp.every((row) => !row.inverted && row.brokerPipsCentis === null)).toBe(true);
	});
});

describe.skipIf(!hasFixtures)(
	'real 28 Sep 2026 aeth: dePrio at FrA1 AC, InV FrA2 AO after it in the minute',
	() => {
		const day = readFixture('sst-list/date_filter_2026-09-28.json') as { data: FixtureSst[] };
		const points = pointsOf(day.data);
		const pipeline = Object.fromEntries(
			CHART_IDS.map((chart) => [
				chart,
				pipelineRows(chart).map((entry, index) => ({
					id: `${chart}#${index}`,
					cells: { ...entry } as Record<string, string>,
				})),
			]),
		) as Record<ChartId, PipelineRow[]>;
		const data = buildTspLogData(
			pipeline,
			NO_PREZONE,
			{ from: '2026-09-28', to: '2026-09-28' },
			points,
		);
		const rows = data.rows.filter((row) => row.chart === 'aeth' && row.windowKind === 'iSP');

		it('the window opens at the #iSP record 06:16 and closes at the dePrio 06:20 (minute inclusive)', () => {
			const window = data.windows.find(
				(entry) => entry.chart === 'aeth' && entry.kind === 'iSP',
			);
			expect(window).toMatchObject({ open: '2026-09-28 06:16', close: '2026-09-28 06:20' });
		});

		it('AO label on the AQH exit row: the side comes from the unique non-FSA entry of the minute', () => {
			expect(rows.map(summary)).toEqual([
				// 06:16 BA(o)-1 (no StoryChar): the InV FrA1-cMR AO label sits on the AQH row, which has no entry.
				['06:16', 'iSP', true, 'Buy', 'Open SHORT (SELL)'],
				['06:16', 'iSP', false, 'Short', null],
				// 06:20: the InV FrA2 AO sorts AFTER the dePrio record of its minute: no order (E7, anomaly).
				['06:20', 'iSP', false, 'Short', 'No order (anomaly)'],
				['06:20', 'iSP', true, 'Buy', 'Close SHORT (BUY)'],
			]);
			expect(data.orderAnomalies.map((entry) => [entry.kind, entry.chart])).toEqual([
				['inv-after-dePrio', 'aeth'],
			]);
		});

		it('the InV FrA1 AC (read BA(c)) closes the broker short opened at 06:16', () => {
			const open = rows.find((row) => row.hhmm === '06:16' && row.inverted);
			const close = rows.find((row) => row.hhmm === '06:20' && row.exit !== '');
			expect(open?.brokerOrder).toBe('Open SHORT (SELL)');
			expect(close?.brokerOrder).toBe('Close SHORT (BUY)');
		});

		it('D75: the window shows +5.10 for the stored -5.10 of the InV FrA1-cMR AC (FrA only, D62)', () => {
			// The fixture window holds nP-1SP AQH xPip 1.2 (id 31562, no FrA: no pips now) and InV FrA1-cMR AC -5.1 (31565).
			const total = dayTotalsOf(rows).find((entry) => entry.windowKind === 'iSP');
			expect(total).toMatchObject({ pipsCentis: 510, brokerPipsCentis: 510 });
		});
	},
);

describe('buildTspLogData: orders, side and inversion join (synthetic)', () => {
	const T = '2026-09-08';
	const range = { from: T, to: T };
	const open = () => sst('peth', `${T} 01:00`, '#iSP');
	const close = () => sst('peth', `${T} 03:00`, '#dePrio #iSP');
	const tsp = () => sst('peth', `${T} 01:00`, '#tSP-1', 1);
	const dePrio = () => sst('peth', `${T} 03:00`, '#dePrio');
	const pipe = (result: { readonly rows: readonly TspLogRow[] }) =>
		result.rows.filter((row) => row.origin === 'pipeline');
	const build = (peth: PipelineRow[], points: SstPoint[]) =>
		buildTspLogData({ ...EMPTY, peth }, NO_PREZONE, range, points);
	const entry = (index: number, hhmm: string, cells: Partial<Record<string, string>>) =>
		cellsRow('peth', index, { time: `${T} ${hhmm}:00`, ...cells });

	it('E2: a pipeline row no order record is joined to has a dash as Broker order, whatever its side', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'GTA MR1-FpFA0' })],
			[tsp(), dePrio()],
		);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'tSP', false, 'Buy', null]]);
	});

	it('a normal FrA AO / AC of a tSP window shows the side as read, and the AC closes the ticket', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '02:00', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC | EZreg' }),
			],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				sst('peth', `${T} 02:00`, 'None', 2, 'FrA1-nMR AC | nMRE-Landing', 2),
				dePrio(),
			],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'tSP', false, 'Buy', 'Open LONG (BUY)'],
			['02:00', 'tSP', false, 'Buy', 'Close LONG (SELL)'],
		]);
		expect(data.unjoinedOrders).toBe(0);
	});

	it('E4: an InV AO inside a tSP window is no order: its row shows No order (InV outside iSP)', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[tsp(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), dePrio()],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'tSP', false, 'Buy', 'No order (InV outside iSP)'],
		]);
	});

	it('a part with a {tag} still matches its InV label, and a Shadow (FSA) row is never an order', () => {
		const data = build(
			[
				entry(0, '01:30', {
					EntryType: 'FSA(o)-n',
					AQGTAtype: 'FrA1-nMR AO {FSP range = 14 minutes}',
				}),
				entry(1, '01:40', { EntryType: 'FSA(o)-n', AQGTAtype: 'FSP' }),
			],
			[
				open(),
				sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'),
				sst('peth', `${T} 01:40`, 'None', null, 'FSP'),
				close(),
			],
		);
		expect(pipe(data).map(summary)).toEqual([
			// R5: a shadow is never an order, so it is never flagged inverted either.
			['01:30', 'iSP', false, 'Shadow', 'No order (shadow)'],
			// FSP is no order record: a dash (E2).
			['01:40', 'iSP', false, 'Shadow', null],
		]);
		expect(pipe(data)[0]?.ref).not.toContain('inverted');
		expect(tspLogKpis(data, data.rows, false).invertedActions).toBe(0);
	});

	it('two non-FSA entries in the minute and no label match: both candidates show "?" (ambiguous)', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: '' }),
				entry(1, '01:30', { EntryType: 'SA(o)-1', AQGTAtype: '' }),
			],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'iSP', true, '?', '?'],
			['01:30', 'iSP', true, '?', '?'],
		]);
	});

	it('an FSA entry plus one real entry and no label match: the unique non-FSA entry is the one', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'FSA(o)-n', AQGTAtype: 'FSP' }),
				entry(1, '01:30', { EntryType: 'SA(o)-1', AQGTAtype: '' }),
			],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'iSP', false, 'Shadow', null],
			['01:30', 'iSP', true, 'Short', 'Open LONG (BUY)'],
		]);
	});

	it('an order record with no entry/exit row in its minute is counted as unjoined (nothing hidden)', () => {
		const data = build(
			[entry(0, '01:30', { action: 'wait' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(data.unjoinedOrders).toBe(1);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'iSP', false, null, null]]);
	});

	it('E9 / R2: a B row with a story label of its own is never taken for the order row (a dash, unjoined)', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'GTA MR1-FpFA0' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'iSP', false, 'Buy', null]]);
		expect(data.unjoinedOrders).toBe(1);
	});

	it('R1: an order record with no pips and no pipeline row in its minute is listed as "?" and counted as unjoined', () => {
		const data = build(
			[entry(0, '01:10', { action: 'wait' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		const inv = data.rows.filter((row) => row.origin === 'sst' && row.action.startsWith('InV'));
		expect(inv.map((row) => [row.hhmm, row.sideRead, row.brokerOrder])).toEqual([
			['01:30', '?', '?'],
		]);
		expect(data.unjoinedOrders).toBe(1);
		expect(tspLogKpis(data, data.rows, false).unjoinedOrders).toBe(1);
	});

	it('an order record outside every window is not listed and not counted', () => {
		const data = build(
			[],
			[open(), close(), sst('peth', `${T} 04:00`, 'None', null, 'InV FrA1-nMR AO')],
		);
		expect(data.rows.some((row) => row.action.startsWith('InV'))).toBe(false);
		expect(data.unjoinedOrders).toBe(0);
	});

	it('E5: after an eGVA #tSP holder the chart does not trade: a FrA AO shows "No order (eGVA holder)"', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[
				tsp(),
				sst('peth', `${T} 01:20`, 'eGVA #tSP-2', 2, 'Blue-VA1-XPip to eGVA', 2),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				dePrio(),
			],
		);
		expect(pipe(data)[0]).toMatchObject({
			windowKind: 'tSP',
			sideRead: 'Buy',
			brokerOrder: 'No order (eGVA holder)',
			inverted: false,
		});
	});

	it('E5: the chart-state, not the minute, decides: an order of the minute before the holder is a normal order', () => {
		const data = build(
			[entry(0, '01:10', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[
				tsp(),
				sst('peth', `${T} 01:10`, 'None', null, 'FrA1-nMR AO'),
				sst('peth', `${T} 01:20`, 'eGVA #tSP-2', 2, 'Blue-VA1-XPip to eGVA', 2),
				dePrio(),
			],
		);
		expect(pipe(data)[0]).toMatchObject({ brokerOrder: 'Open LONG (BUY)' });
	});

	it('E5: the pips of the eGVA state are not Broker pips, and an AC that closes an open InV ticket still closes', () => {
		const data = build(
			[entry(0, '01:10', { EntryType: 'SA(o)-2', AQGTAtype: 'FrA1-nMR AO' })],
			[
				open(),
				sst('peth', `${T} 01:10`, 'None', null, 'InV FrA1-nMR AO'),
				sst('peth', `${T} 01:30`, 'eGVA #tSP-2', 3, 'Blue-VA1-XPip to eGVA', 3),
				sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1-nMR AC', -2),
				close(),
			],
		);
		expect(pipe(data)[0]).toMatchObject({ inverted: true, brokerOrder: 'Open LONG (BUY)' });
		const acRow = data.rows.find((row) => row.hhmm === '02:00');
		expect(acRow).toMatchObject({ origin: 'sst', inverted: true, brokerOrder: '?' });
		// D62: the eGVA-state record is a Blue-VA1 xPip: its 3.00 is no pips at all any more (was 3.00 as read, no Broker
		// pips); only the InV FrA1 AC -2.00 counts: stored -2.00, inverted +2.00 (D75).
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({
			pipsCentis: 200,
			brokerPipsCentis: 200,
		});
	});

	it('E1 / E11: a #shadowVoid AO shows No order (shadowVoid) and has no broker pips; its AC closes nothing', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[
				tsp(),
				sst('peth', `${T} 01:30`, '#shadowVoid', null, 'FrA1-nMR AO'),
				sst('peth', `${T} 02:00`, 'None', null, 'FrA1-nMR AC'),
				dePrio(),
			],
		);
		expect(pipe(data)[0]).toMatchObject({
			brokerOrder: 'No order (shadowVoid)',
			inverted: false,
		});
		const ac = data.rows.find((row) => row.hhmm === '02:00');
		expect(ac?.brokerOrder).toBe('No order (no open ticket)');
	});

	it('E1: a #shadowVoid AC still closes the existing ticket (the row shows the close)', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '02:00', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				sst('peth', `${T} 02:00`, '#shadowVoid', null, 'FrA1-nMR AC'),
				dePrio(),
			],
		);
		expect(pipe(data).map((row) => row.brokerOrder)).toEqual([
			'Open LONG (BUY)',
			'Close LONG (SELL)',
		]);
	});

	it('F7 / E2 wins: a non-order record with #shadowVoid shows the dash, but its pips are no Broker pips', () => {
		const data = buildTspLogData(EMPTY, NO_PREZONE, range, [
			sst('peth', `${T} 01:00`, '#iSP'),
			sst('peth', `${T} 01:10`, '#shadowVoid', 5, 'Blue-VA1-XPip', 5),
			close(),
		]);
		const row = data.rows.find((entry) => entry.hhmm === '01:10');
		// D62: an xPip record has no pips at all in the TSP Log, so no Broker pips either.
		expect(row).toMatchObject({ brokerOrder: null, pipsCentis: null, brokerPipsCentis: null });
	});

	it('F7: an order record that matches no B row is an sst-built row with side ? and broker order ?', () => {
		const data = build(
			[],
			[tsp(), sst('peth', `${T} 01:30`, 'None', 2, 'FrA1-nMR AO', 2), dePrio()],
		);
		const row = data.rows.find((entry) => entry.hhmm === '01:30');
		expect(row).toMatchObject({ origin: 'sst', sideRead: '?', brokerOrder: '?' });
		expect(data.unjoinedOrders).toBe(1);
	});

	it('F1: an AO read as FSA shows No order (shadow), has no Broker pips, and its AC has no ticket', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'FSA(o)-n', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '02:00', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				open(),
				sst('peth', `${T} 01:30`, 'None', 3, 'InV FrA1-nMR AO', 3),
				sst('peth', `${T} 02:00`, 'None', 2, 'InV FrA1-nMR AC', 2),
				close(),
			],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'iSP', false, 'Shadow', 'No order (shadow)'],
			['02:00', 'iSP', false, 'Buy', 'No order (no open ticket)'],
		]);
		expect(pipe(data).map((row) => row.brokerPipsCentis)).toEqual([null, null]);
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({
			// D75: a refused InV order still shows the inverted sign, but it never trades: no Broker pips.
			pipsCentis: -500,
			brokerPipsCentis: null,
		});
	});

	it('F1: an AC read as FSA still closes the ticket of a real AO (the ledger never forgets a held position)', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '02:00', { ExitType: 'FSA(c)-n', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				sst('peth', `${T} 02:00`, 'None', null, 'FrA1-nMR AC'),
				dePrio(),
			],
		);
		expect(pipe(data).map((row) => row.brokerOrder)).toEqual([
			'Open LONG (BUY)',
			'Close LONG (SELL)',
		]);
	});

	it('F2: an effective AC after the window end is listed as a close-only row of its window (pipeline row)', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '03:30', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				dePrio(),
				sst('peth', `${T} 03:30`, 'None', 2, 'FrA1-nMR AC', 2),
			],
		);
		const late = data.rows.find((row) => row.hhmm === '03:30');
		expect(late).toMatchObject({
			origin: 'pipeline',
			windowKind: 'tSP',
			windowKey: data.windows[0]?.key,
			brokerOrder: 'Close LONG (SELL)',
			pipsCentis: 200,
		});
		expect(late?.ref).toContain('after the window end');
		expect(data.outsideWindows).toBe(0);
		expect(data.unjoinedOrders).toBe(0);
	});

	it('F2: with no pipeline row the late AC is an sst-built close-only row, counted as unjoined', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'SA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				dePrio(),
				sst('peth', `${T} 03:30`, 'None', null, 'FrA1-nMR AC'),
			],
		);
		const late = data.rows.find((row) => row.hhmm === '03:30');
		expect(late).toMatchObject({ origin: 'sst', sideRead: '?', brokerOrder: '?' });
		expect(late?.windowKey).toBe(data.windows[0]?.key);
		expect(data.unjoinedOrders).toBe(1);
	});

	it('F2: an AC that lies in a later window of the chart is listed once, in that window', () => {
		const data = build(
			[
				entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '04:30', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				tsp(),
				sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'),
				dePrio(),
				sst('peth', `${T} 04:00`, '#tSP-2'),
				sst('peth', `${T} 04:30`, 'None', null, 'FrA1-nMR AC'),
				sst('peth', `${T} 05:00`, '#dePrio'),
			],
		);
		const late = data.rows.filter((row) => row.hhmm === '04:30');
		expect(late).toHaveLength(1);
		expect(late[0]?.windowKey).toBe(data.windows[1]?.key);
	});

	it('F3: a plain AO outside every window is not listed, and its AC finds no ticket', () => {
		const data = build(
			[entry(0, '03:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[tsp(), dePrio(), sst('peth', `${T} 03:30`, 'None', null, 'FrA1-nMR AO')],
		);
		expect(data.rows.some((row) => row.hhmm === '03:30')).toBe(false);
		expect(data.outsideWindows).toBe(1);
	});

	it('E7: the InV AC that sorts after the dePrio row of its minute is listed and closes its ticket', () => {
		const data = build(
			[
				entry(0, '01:10', { EntryType: 'SA(o)-1', AQGTAtype: 'FrA1-nMR AO' }),
				entry(1, '01:10', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA2-nMR AO' }),
				entry(2, '02:00', { ExitType: 'BA(c)-2', AQGTAtype: 'FrA2-nMR AC' }),
				entry(3, '02:00', { ExitType: 'SA(c)-1', AQGTAtype: 'FrA1-nMR AC' }),
			],
			[
				open(),
				sst('peth', `${T} 01:10`, 'None', null, 'InV FrA1-nMR AO'),
				sst('peth', `${T} 01:10`, 'None', null, 'InV FrA2-nMR AO'),
				sst('peth', `${T} 02:00`, '#dePrio #iSP', 1, 'InV FrA2-nMR AC', 1),
				sst('peth', `${T} 02:00`, 'None', 2, 'InV FrA1-nMR AC', 2),
			],
		);
		expect(pipe(data).map((row) => [row.hhmm, row.brokerOrder])).toEqual([
			['01:10', 'Open LONG (BUY)'],
			['01:10', 'Open SHORT (SELL)'],
			['02:00', 'Close SHORT (BUY)'],
			['02:00', 'Close LONG (SELL)'],
		]);
		expect(data.orderAnomalies).toEqual([]);
	});

	it('E10: a FrA AO without InV inside an iSP window is an anomaly: its row shows No order (anomaly), reported', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'FrA1-nMR AO'), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ brokerOrder: 'No order (anomaly)', inverted: false });
		expect(data.orderAnomalies.map((entry) => entry.kind)).toEqual(['plain-in-iSP']);
		expect(tspLogKpis(data, data.rows, false).orderAnomalies).toBe(1);
	});

	it('E6: a plain #dePrio does not close the iSP window: a row after it stays in the iSP window', () => {
		const data = build(
			[entry(0, '02:30', { EntryType: 'SA(o)-1', AQGTAtype: 'FrA1-nMR AO' })],
			[
				open(),
				sst('peth', `${T} 02:00`, '#dePrio'),
				sst('peth', `${T} 02:30`, 'None', null, 'InV FrA1-nMR AO'),
			],
		);
		expect(pipe(data).map(summary)).toEqual([
			['02:30', 'iSP', true, 'Short', 'Open LONG (BUY)'],
		]);
		expect(data.windows[0]).toMatchObject({ kind: 'iSP', closedBy: 'day-end' });
	});

	it('an entry and an exit on one row with no order record: side "?", no Broker order (a dash)', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'BA(o)-1', ExitType: 'SA(c)-1' })],
			[open(), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ sideRead: '?', brokerOrder: null });
	});

	it('an unrecognised EntryType is side "?", no Broker order', () => {
		const data = build([entry(0, '01:30', { EntryType: 'ZZ-1' })], [open(), close()]);
		expect(pipe(data)[0]).toMatchObject({ sideRead: '?', brokerOrder: null });
	});

	it('an order record whose B row side is unknown shows "?" (never a guess)', () => {
		const data = build(
			[entry(0, '01:30', { EntryType: 'ZZ-1', AQGTAtype: 'FrA1-nMR AO' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ sideRead: '?', brokerOrder: '?' });
	});

	it('a pipeline row that is not a transaction of the window keeps side null (action only)', () => {
		const data = build([entry(0, '01:30', { action: 'RMS' })], [open(), close()]);
		expect(pipe(data)[0]).toMatchObject({ sideRead: null, brokerOrder: null, inverted: false });
	});

	it('Broker pips dedup: split rows of one InV event count once, and flip once', () => {
		const AT = `${T} 02:00`;
		const data = build(
			[],
			[
				open(),
				sst('peth', `${T} 01:50`, 'None', null, 'InV FrA2-nMR AO'),
				sst('peth', AT, 'None', -1.7, 'InV FrA2-nMR AC', -1.7),
				// D62: the Landing / regSVA copies carry no pips (only the InV FrA record does): -1.70 once, flipped once.
				sst('peth', AT, 'None', -1.7, 'nMRE-Landing', -1.7),
				sst('peth', AT, 'None', -1.7, 'regSVA', -1.7),
				close(),
			],
		);
		const totals = dayTotalsOf(data.rows);
		expect(totals).toHaveLength(1);
		expect(totals[0]).toMatchObject({
			windowKind: 'iSP',
			pipsCentis: 170,
			brokerPipsCentis: 170,
		});
	});

	it('a non-InV record with another aq_num in the same minute is not flipped', () => {
		const AT = `${T} 02:00`;
		const data = build(
			[],
			[
				open(),
				sst('peth', `${T} 01:50`, 'None', null, 'InV FrA2-nMR AO'),
				sst('peth', AT, 'None', -1.7, 'InV FrA2-nMR AC', -1.7),
				// D62: a non-InV FrA record (a cMCE-Landing 4 would count no pips now).
				sst('peth', AT, 'None', 4, 'FrA1-nMR AC', 4),
				close(),
			],
		);
		// D62: the second record must be a FrA record to count pips at all; a non-InV FrA AC inside an iSP window trades
		// nothing ('No order (no open ticket)'), so it has no Broker pips (was 5.70 = 1.70 + the 4.00 cMCE-Landing as
		// read). D75: Pips 5.70 = 1.70 (inverted) + 4.00 (no InV, as stored); Broker pips 1.70 without the 4.00.
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({ pipsCentis: 570, brokerPipsCentis: 170 });
	});

	it('the iSP window and the tSP window of one day get their own Total rows, tSP first', () => {
		const data = buildTspLogData({ ...EMPTY, peth: [], pbtc: [] }, NO_PREZONE, range, [
			sst('pbtc', `${T} 01:00`, '#tSP-1', 5, 'FrA1-nMR AC', 5),
			sst('pbtc', `${T} 02:00`, '#dePrio'),
			open(),
			sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1-nMR AC', -2),
			close(),
		]);
		const asc = flatLogItems(sortTspRows(data.rows, 'asc'), 'asc');
		const totals = asc.filter(
			(item): item is Extract<TspLogItem, { type: 'total' }> => item.type === 'total',
		);
		expect(
			totals.map((item) => [item.key, item.total.windowKind, item.total.pipsCentis]),
		).toEqual([
			[`total|${T}`, 'tSP', 500],
			[`total|${T}|iSP`, 'iSP', 200],
		]);
		const desc = flatLogItems(sortTspRows(data.rows, 'desc'), 'desc');
		const descTotals = desc.filter((item) => item.type === 'total').map((item) => item.key);
		expect(descTotals).toEqual([`total|${T}|iSP`, `total|${T}`]);
		const groups = groupTspRows(sortTspRows(data.rows, 'asc'));
		const grouped = groupedLogItems(groups, new Set(), data.rows, 'asc');
		expect(grouped.filter((item) => item.type === 'total').map((item) => item.key)).toEqual([
			`total|${T}`,
			`total|${T}|iSP`,
		]);
	});

	it('totalRef names the kind and says the iSP pips are inverted (D75)', () => {
		const data = build(
			[],
			[open(), sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1 AC', -2), close()],
		);
		const total = dayTotalsOf(data.rows)[0];
		if (!total) throw new Error('no total');
		expect(totalRef(total)).toContain('iSP window');
		expect(totalRef(total)).toContain('an InV close shows the opposite sign');
		expect(totalRef(total)).not.toContain('as read');
	});

	it('D75: aeth 21 Dec Zone 3 case: InV FrA1 AC read -4.80 shows +4.80 on the row, the total and the search', () => {
		const data = build(
			[
				entry(0, '01:39', { EntryType: 'BA(o)-1', AQGTAtype: 'FrA1-cMR AO' }),
				entry(1, '02:18', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-cMR AC' }),
			],
			[
				open(),
				sst('peth', `${T} 01:39`, 'None', null, 'InV FrA1-cMR AO'),
				sst('peth', `${T} 02:18`, 'None', -4.8, 'InV FrA1-cMR AC', -4.8),
				close(),
			],
		);
		const row = pipe(data).find((item) => item.hhmm === '02:18');
		expect(row).toMatchObject({ pipsCentis: 480, brokerOrder: 'Close SHORT (BUY)' });
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({ pipsCentis: 480 });
		expect(applyTspFilters(data.rows, { ...NO_FILTER, q: '-4.80' })).toHaveLength(0);
		expect(applyTspFilters(data.rows, { ...NO_FILTER, q: '4.80' })).toHaveLength(1);
	});

	it('D75: the sign follows the InV label of the record, Broker pips follow the ticket', () => {
		const plainClose = build(
			[],
			[
				open(),
				sst('peth', `${T} 01:10`, 'None', null, 'InV FrA1-cMR AO'),
				sst('peth', `${T} 01:30`, 'None', -4.8, 'FrA1-cMR AC', -4.8),
				close(),
			],
		);
		expect(dayTotalsOf(plainClose.rows)[0]).toMatchObject({
			pipsCentis: -480,
			brokerPipsCentis: 480,
		});
		const invClose = build(
			[],
			[
				sst('peth', `${T} 00:10`, '#tSP-1', 1),
				sst('peth', `${T} 00:20`, 'None', null, 'FrA1-cMR AO'),
				sst('peth', `${T} 00:30`, '#dePrio'),
				open(),
				sst('peth', `${T} 01:30`, 'None', -4.8, 'InV FrA1-cMR AC', -4.8),
				close(),
			],
		);
		const isp = dayTotalsOf(invClose.rows).find((total) => total.windowKind === 'iSP');
		expect(isp).toMatchObject({ pipsCentis: 480 });
	});

	it('D75: the MC group subtotal of the iSP rows is inverted', () => {
		const data = build(
			[entry(0, '02:00', { ExitType: 'BA(c)-1', AQGTAtype: 'FrA1-nMR AC', MC_id: 'm' })],
			[open(), sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1-nMR AC', -2), close()],
		);
		const sums = groupTspRows(sortTspRows(data.rows, 'asc')).map(groupIspPips);
		expect(sums.some((sum) => sum?.pipsCentis === 200)).toBe(true);
	});

	it('D75: an InV record in a tSP window keeps the stored sign (no inversion in a tSP), and 0 stays 0', () => {
		const inTsp = build(
			[],
			[tsp(), sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1-nMR AC', -2), dePrio()],
		);
		expect(dayTotalsOf(inTsp.rows)[0]).toMatchObject({ windowKind: 'tSP', pipsCentis: -200 });
		const zero = build(
			[],
			[open(), sst('peth', `${T} 02:00`, 'None', 0, 'InV FrA1-nMR AC', 0), close()],
		);
		expect(Object.is(dayTotalsOf(zero.rows)[0]?.pipsCentis, 0)).toBe(true);
	});
});

describe('filters, kpis and csv with an iSP window', () => {
	const T = '2026-09-08';
	const range = { from: T, to: T };
	const points = [
		sst('peth', `${T} 01:00`, '#tSP-1', 5, 'FrA1-nMR AC', 5),
		sst('peth', `${T} 02:00`, '#dePrio'),
		sst('pbtc', `${T} 03:00`, '#iSP'),
		sst('pbtc', `${T} 03:05`, 'None', null, 'InV FrA1-nMR AO'),
		sst('pbtc', `${T} 03:10`, 'None', -2, 'InV FrA1-nMR AC', -2),
		sst('pbtc', `${T} 04:00`, '#dePrio #iSP'),
	];
	const data = buildTspLogData(EMPTY, NO_PREZONE, range, points);

	it('the Kind filter shows only the rows of one window kind and re-assigns the pips carrier', () => {
		const isp = applyTspFilters(data.rows, { ...NO_FILTER, windowKind: 'iSP' });
		expect(isp.every((row) => row.windowKind === 'iSP')).toBe(true);
		expect(isp.length).toBeGreaterThan(0);
		const tsp = applyTspFilters(data.rows, { ...NO_FILTER, windowKind: 'tSP' });
		expect(tsp.every((row) => row.windowKind === 'tSP')).toBe(true);
		expect(applyTspFilters(data.rows, { ...NO_FILTER, windowKind: 'all' })).toHaveLength(
			data.rows.length,
		);
		expect(applyTspFilters(data.rows, NO_FILTER)).toHaveLength(data.rows.length);
	});

	it('kpis: total pips is tSP only, the inverted iSP pips have their own figure', () => {
		const kpis = tspLogKpis(data, data.rows, false);
		expect(kpis).toMatchObject({
			windows: 1,
			ispWindows: 1,
			totalPipsCentis: 500,
			ispPipsCentis: 200,
			brokerPipsCentis: 200,
			invertedActions: 2,
		});
	});

	it('csv: Kind, Side (read), Broker order columns (no Broker pips column, D70), one Total line per kind', () => {
		const columns = pipelineColumnsOf([], { variant: 'tsp-log' });
		const csv = toTspLogCsv(columns, flatLogItems(sortTspRows(data.rows, 'asc'), 'asc'));
		const lines = csv.trim().split('\r\n');
		const header = lines[0]?.split(',') ?? [];
		expect(header).toEqual(expect.arrayContaining(['Kind', 'Side (read)', 'Pips']));
		expect(header).not.toContain('Broker pips');
		expect(header.some((cell) => cell.startsWith('Broker order'))).toBe(true);
		expect(lines.filter((line) => line.startsWith('Total pips,'))).toHaveLength(1);
		expect(lines.filter((line) => line.startsWith('Total pips (iSP),'))).toHaveLength(1);
		const ispLine = lines.find((line) => line.startsWith('Total pips (iSP),')) ?? '';
		expect(ispLine).toContain('2.00');
		expect(ispLine).not.toContain('-2.00');
		const kindIndex = header.indexOf('Kind');
		const body = lines.filter((line) => !line.startsWith('Total pips') && line !== lines[0]);
		expect(body.some((line) => line.split(',')[kindIndex] === 'iSP')).toBe(true);
		expect(body.some((line) => line.split(',')[kindIndex] === 'tSP')).toBe(true);
	});
});
