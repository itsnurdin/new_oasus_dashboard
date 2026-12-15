import { describe, expect, it } from 'vitest';
import { toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import {
	applyTspFilters,
	buildTspLogData,
	dayTotalsOf,
	flatLogItems,
	groupedLogItems,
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
 * iSP windows, side and broker order of the TSP Log. The broker rule is the operator's note of 2026-12-15 and stays
 * UNVERIFIED until the operator confirms it: no inversion in tSP; in an iSP an `InV` record is sent to the broker as
 * the OPPOSITE of the side read (BA(o) -> SELL, SA(o) -> BUY), and its close closes the ticket that was opened.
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
		expect(data.unjoinedInversions).toBe(0);
	});

	it('lists every pipeline row of the window, side joined by the StoryChar label', () => {
		expect(isp.map(summary)).toEqual([
			// opener minute: the GTA action row has no side; the AQH exit is no InV record: as read.
			['05:06', 'iSP', false, null, null],
			['05:06', 'iSP', false, 'Short', 'Close BUY'],
			['05:21', 'iSP', true, 'Short', 'Open BUY'],
			['05:22', 'iSP', true, 'Buy', 'Open SELL (short)'],
			['05:22', 'iSP', true, 'Short', 'Close SELL'],
			// dePrio minute: a normal GTA entry (no InV record) is NOT flipped, the InV close is.
			['05:23', 'iSP', false, 'Short', 'Open SELL (short)'],
			['05:23', 'iSP', true, 'Buy', 'Close BUY'],
		]);
	});

	it('the broker closes what it opened: SELL open (BA read) is closed by BUY, BUY open by SELL', () => {
		const byClock = (hhmm: string, field: 'entry' | 'exit') =>
			isp.find((row) => row.hhmm === hhmm && row[field] !== '' && row.inverted);
		expect(byClock('05:21', 'entry')?.brokerOrder).toBe('Open BUY'); // SA(o)-2 read Short
		expect(byClock('05:22', 'exit')?.brokerOrder).toBe('Close SELL'); // SA(c)-2 closes that ticket
		expect(byClock('05:22', 'entry')?.brokerOrder).toBe('Open SELL (short)'); // BA(o)-2 read Buy
		expect(byClock('05:23', 'exit')?.brokerOrder).toBe('Close BUY'); // BA(c)-2 closes that ticket
	});

	it('pips as read and Broker pips (-pips of the InV rows) are separate columns of one window', () => {
		const asRead = isp.map((row) => row.pipsCentis);
		expect(asRead).toEqual([770, null, null, 410, null, -170, null]);
		expect(isp.map((row) => row.brokerPipsCentis)).toEqual([
			770,
			null,
			null,
			-410,
			null,
			170,
			null,
		]);
	});

	it('the Total rows are separate per kind: tSP 3.70 (unchanged), iSP 10.10 as read and 5.30 broker', () => {
		const totals = dayTotalsOf(data.rows);
		expect(
			totals.map((t) => [t.windowKind, t.windows, t.pipsCentis, t.brokerPipsCentis]),
		).toEqual([
			['tSP', 1, 370, null],
			['iSP', 1, 1010, 530],
		]);
		const kpis = tspLogKpis(data, data.rows, false);
		expect(kpis).toMatchObject({
			windows: 1,
			ispWindows: 1,
			totalPipsCentis: 370,
			ispPipsCentis: 1010,
			brokerPipsCentis: 530,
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
		expect(sstOnly.unjoinedInversions).toBe(4);
		const plain = rows.filter((row) => !row.inverted);
		expect(plain.every((row) => row.sideRead === null && row.brokerOrder === null)).toBe(true);
		// the pips: 7.70 (AQH, as read) + 4.10 + -1.70 as read; broker flips only the InV ones.
		const totals = dayTotalsOf(rows);
		expect(totals[0]).toMatchObject({ pipsCentis: 1010, brokerPipsCentis: 530 });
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
				['06:16', 'iSP', true, 'Buy', 'Open SELL (short)'],
				['06:16', 'iSP', false, 'Short', 'Close BUY'],
				// 06:20: the InV FrA2 AO row after the dePrio record is still in the minute and is flipped.
				['06:20', 'iSP', true, 'Short', 'Open BUY'],
				['06:20', 'iSP', true, 'Buy', 'Close BUY'],
			]);
		});

		it('the InV FrA1 AC (read BA(c)) closes the broker short opened at 06:16', () => {
			const open = rows.find((row) => row.hhmm === '06:16' && row.inverted);
			const close = rows.find((row) => row.hhmm === '06:20' && row.exit !== '');
			expect(open?.brokerOrder).toBe('Open SELL (short)');
			expect(close?.brokerOrder).toBe('Close BUY');
		});

		it('broker pips of the window: 1.20 as read + 5.10 (the -5.10 InV AC flipped)', () => {
			const total = dayTotalsOf(rows).find((entry) => entry.windowKind === 'iSP');
			expect(total).toMatchObject({ pipsCentis: -390, brokerPipsCentis: 630 });
		});
	},
);

describe('buildTspLogData: side and inversion join (synthetic)', () => {
	const T = '2026-09-08';
	const range = { from: T, to: T };
	const open = () => sst('peth', `${T} 01:00`, '#iSP');
	const close = () => sst('peth', `${T} 03:00`, '#dePrio #iSP');
	const pipe = (result: { readonly rows: readonly TspLogRow[] }) =>
		result.rows.filter((row) => row.origin === 'pipeline');
	const build = (peth: PipelineRow[], points: SstPoint[]) =>
		buildTspLogData({ ...EMPTY, peth }, NO_PREZONE, range, points);

	it('no inversion in a tSP: an InV-labelled record inside a tSP window is as read', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'BA(o)-1',
					AQGTAtype: 'FrA1-nMR AO',
				}),
			],
			[
				sst('peth', `${T} 01:00`, '#tSP-1', 1),
				sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'),
				sst('peth', `${T} 03:00`, '#dePrio'),
			],
		);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'tSP', false, 'Buy', 'Open BUY']]);
	});

	it('a part with a {tag} still matches its InV label, and a Shadow (FSA) row is never an order', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'FSA(o)-n',
					AQGTAtype: 'FrA1-nMR AO {FSP range = 14 minutes}',
				}),
				cellsRow('peth', 1, {
					time: `${T} 01:40:00`,
					EntryType: 'FSA(o)-n',
					AQGTAtype: 'FSP',
				}),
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
			['01:40', 'iSP', false, 'Shadow', 'No order (shadow)'],
		]);
		expect(pipe(data)[0]?.ref).not.toContain('inverted');
		expect(tspLogKpis(data, data.rows, false).invertedActions).toBe(0);
	});

	it('two non-FSA entries in the minute and no label match: both candidates show "?" (ambiguous)', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'BA(o)-1',
					AQGTAtype: '',
				}),
				cellsRow('peth', 1, {
					time: `${T} 01:30:00`,
					EntryType: 'SA(o)-1',
					AQGTAtype: '',
				}),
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
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'FSA(o)-n',
					AQGTAtype: 'FSP',
				}),
				cellsRow('peth', 1, { time: `${T} 01:30:00`, EntryType: 'SA(o)-1', AQGTAtype: '' }),
			],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data).map(summary)).toEqual([
			['01:30', 'iSP', false, 'Shadow', 'No order (shadow)'],
			['01:30', 'iSP', true, 'Short', 'Open BUY'],
		]);
	});

	it('an InV record with no entry/exit row in its minute is counted as unjoined (nothing hidden)', () => {
		const data = build(
			[cellsRow('peth', 0, { time: `${T} 01:30:00`, action: 'wait' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(data.unjoinedInversions).toBe(1);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'iSP', false, null, null]]);
	});

	it('R2: a normal entry with a story label of its own is never taken for the InV row (as read, unjoined)', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'BA(o)-1',
					AQGTAtype: 'GTA MR1-FpFA0',
				}),
			],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		expect(pipe(data).map(summary)).toEqual([['01:30', 'iSP', false, 'Buy', 'Open BUY']]);
		expect(data.unjoinedInversions).toBe(1);
	});

	it('R1: an InV AO with no pips and no pipeline row in its minute is listed as "?" and counted as unjoined', () => {
		const data = build(
			[cellsRow('peth', 0, { time: `${T} 01:10:00`, action: 'wait' })],
			[open(), sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'), close()],
		);
		const inv = data.rows.filter((row) => row.origin === 'sst' && row.action.startsWith('InV'));
		expect(inv.map((row) => [row.hhmm, row.sideRead, row.brokerOrder])).toEqual([
			['01:30', '?', '?'],
		]);
		expect(data.unjoinedInversions).toBe(1);
		expect(tspLogKpis(data, data.rows, false).unjoinedInversions).toBe(1);
	});

	it('R1: an InV record outside the iSP window is not listed and not counted', () => {
		const data = build(
			[],
			[open(), close(), sst('peth', `${T} 04:00`, 'None', null, 'InV FrA1-nMR AO')],
		);
		expect(data.rows.some((row) => row.action.startsWith('InV'))).toBe(false);
		expect(data.unjoinedInversions).toBe(0);
	});

	it('R3: an eGVA #tSP holder never trades: its minute shows "No order (eGVA holder)", no broker pips', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'BA(o)-1',
					AQGTAtype: 'GTA MR1-FpFA0',
				}),
			],
			[
				sst('peth', `${T} 01:00`, '#tSP-1', 1),
				sst('peth', `${T} 01:30`, 'eGVA #tSP-2', 2, 'Blue-VA1-XPip to eGVA', 2),
				sst('peth', `${T} 03:00`, '#dePrio'),
			],
		);
		const row = pipe(data)[0];
		expect(row).toMatchObject({
			windowKind: 'tSP',
			sideRead: 'Buy',
			brokerOrder: 'No order (eGVA holder)',
			inverted: false,
		});
	});

	it('R3: the pips of an eGVA holder event are not Broker pips, and an InV-joined row in that minute stays inverted', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'SA(o)-2',
					AQGTAtype: 'FrA1-nMR AO',
				}),
			],
			[
				open(),
				sst('peth', `${T} 01:30`, 'eGVA #tSP-2', 3, 'Blue-VA1-XPip to eGVA', 3),
				sst('peth', `${T} 01:30`, 'None', null, 'InV FrA1-nMR AO'),
				sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1-nMR AC', -2),
				close(),
			],
		);
		expect(pipe(data)[0]).toMatchObject({ inverted: true, brokerOrder: 'Open BUY' });
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({ pipsCentis: 100, brokerPipsCentis: 200 });
	});

	it('a pipeline row that is not a transaction of the window keeps side null (action only)', () => {
		const data = build(
			[cellsRow('peth', 0, { time: `${T} 01:30:00`, action: 'RMS' })],
			[open(), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ sideRead: null, brokerOrder: null, inverted: false });
	});

	it('an entry and an exit on one row is "?" for the order (never a guess)', () => {
		const data = build(
			[
				cellsRow('peth', 0, {
					time: `${T} 01:30:00`,
					EntryType: 'BA(o)-1',
					ExitType: 'SA(c)-1',
				}),
			],
			[open(), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ sideRead: '?', brokerOrder: '?' });
	});

	it('an unrecognised EntryType is "?"', () => {
		const data = build(
			[cellsRow('peth', 0, { time: `${T} 01:30:00`, EntryType: 'ZZ-1' })],
			[open(), close()],
		);
		expect(pipe(data)[0]).toMatchObject({ sideRead: '?', brokerOrder: '?' });
	});

	it('Broker pips dedup: split rows of one InV event count once, and flip once', () => {
		const AT = `${T} 02:00`;
		const data = build(
			[],
			[
				open(),
				sst('peth', AT, 'None', -1.7, 'InV FrA2-nMR AC', -1.7),
				sst('peth', AT, 'None', -1.7, 'nMRE-Landing', -1.7),
				sst('peth', AT, 'None', -1.7, 'regSVA', -1.7),
				close(),
			],
		);
		const totals = dayTotalsOf(data.rows);
		expect(totals).toHaveLength(1);
		expect(totals[0]).toMatchObject({
			windowKind: 'iSP',
			pipsCentis: -170,
			brokerPipsCentis: 170,
		});
	});

	it('a non-InV record with another aq_num in the same minute is not flipped', () => {
		const AT = `${T} 02:00`;
		const data = build(
			[],
			[
				open(),
				sst('peth', AT, 'None', -1.7, 'InV FrA2-nMR AC', -1.7),
				sst('peth', AT, 'None', 4, 'cMCE-Landing', 4),
				close(),
			],
		);
		expect(dayTotalsOf(data.rows)[0]).toMatchObject({ pipsCentis: 230, brokerPipsCentis: 570 });
	});

	it('the iSP window and the tSP window of one day get their own Total rows, tSP first', () => {
		const data = buildTspLogData({ ...EMPTY, peth: [], pbtc: [] }, NO_PREZONE, range, [
			sst('pbtc', `${T} 01:00`, '#tSP-1', 5),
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
			[`total|${T}|iSP`, 'iSP', -200],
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

	it('totalRef names the kind and says the broker pips are separate', () => {
		const data = build(
			[],
			[open(), sst('peth', `${T} 02:00`, 'None', -2, 'InV FrA1 AC', -2), close()],
		);
		const total = dayTotalsOf(data.rows)[0];
		if (!total) throw new Error('no total');
		expect(totalRef(total)).toContain('iSP window');
		expect(totalRef(total)).toContain('Broker pips');
	});
});

describe('filters, kpis and csv with an iSP window', () => {
	const T = '2026-09-08';
	const range = { from: T, to: T };
	const points = [
		sst('peth', `${T} 01:00`, '#tSP-1', 5),
		sst('peth', `${T} 02:00`, '#dePrio'),
		sst('pbtc', `${T} 03:00`, '#iSP'),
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

	it('kpis: total pips is tSP only, the iSP pips and the broker pips have their own figures', () => {
		const kpis = tspLogKpis(data, data.rows, false);
		expect(kpis).toMatchObject({
			windows: 1,
			ispWindows: 1,
			totalPipsCentis: 500,
			ispPipsCentis: -200,
			brokerPipsCentis: 200,
			invertedActions: 1,
		});
	});

	it('csv: Kind, Side (read), Broker order columns, one Total line per kind, broker pips column', () => {
		const columns = pipelineColumnsOf([], { variant: 'tsp-log' });
		const csv = toTspLogCsv(columns, flatLogItems(sortTspRows(data.rows, 'asc'), 'asc'));
		const lines = csv.trim().split('\r\n');
		const header = lines[0]?.split(',') ?? [];
		expect(header).toEqual(
			expect.arrayContaining(['Kind', 'Side (read)', 'Pips', 'Broker pips']),
		);
		expect(header.some((cell) => cell.startsWith('Broker order'))).toBe(true);
		expect(lines.filter((line) => line.startsWith('Total pips,'))).toHaveLength(1);
		expect(lines.filter((line) => line.startsWith('Total pips (iSP),'))).toHaveLength(1);
		const ispLine = lines.find((line) => line.startsWith('Total pips (iSP),')) ?? '';
		expect(ispLine).toContain('-2.00');
		expect(ispLine).toContain('2.00');
		const kindIndex = header.indexOf('Kind');
		const body = lines.filter((line) => !line.startsWith('Total pips') && line !== lines[0]);
		expect(body.some((line) => line.split(',')[kindIndex] === 'iSP')).toBe(true);
		expect(body.some((line) => line.split(',')[kindIndex] === 'tSP')).toBe(true);
	});
});
