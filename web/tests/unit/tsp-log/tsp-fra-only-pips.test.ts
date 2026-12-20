import { describe, expect, it } from 'vitest';
import { countedPips } from '@/app/(dashboard)/tsp-log/_lib/pips';
import {
	applyTspFilters,
	buildTspLogData,
	dayTotalsOf,
	type TspLogRow,
	tspLogKpis,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import type { SstPoint } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import type { ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

/**
 * D62 (operator 2026-12-21): the TSP Log counts and shows the pips of the FrA records only (`FrAn-cMR|nMR AO|AC`,
 * optional `InV ` prefix, optional ` | ...` tail). Every other record (AQH, vGVA, pink / Blue VA2 xPip, preAQ,
 * ShadowBlue VA, regSVA, landings, cMCE ...) keeps its row and its status but contributes no pips: a dash in the Pips
 * column, and no part of the minute pips, the Total pips, the group subtotal, the KPIs, the Broker pips or the CSV.
 */
const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const NO_PREZONE = createPrezoneIndex([]);
const NO_FILTER = { kind: 'all', q: '', hidden: [] } as const;
const T = '2026-09-08';
const D8 = { from: T, to: T };

let nextId = 9000;
function sst(
	clock: string,
	status: string | null,
	pips: number | null,
	storyAction: string | null,
	aqNum: number | null = pips,
	chart: ChartId = 'peth',
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${T}T${clock}:00+00:00`,
		status,
		pips,
		aqNum,
		storyAction,
	};
}
const build = (peth: PipelineRow[], points: SstPoint[]) =>
	buildTspLogData({ ...EMPTY, peth }, NO_PREZONE, D8, points);
const pipsOf = (rows: readonly TspLogRow[]) => rows.map((row) => row.pipsCentis);

describe('countedPips: only a FrA story action keeps its pips', () => {
	it.each([
		'FrA1-cMR AO',
		'FrA1-cMR AC',
		'FrA2-nMR AO',
		'FrA2-nMR AC',
		'InV FrA2-nMR AC',
		'InV FrA1-cMR AO',
		'FrA1-nMR AC | EZreg',
		'FrA1-nMR AC | nMRE-Landing | regSVA',
		'  FrA3-cMR AC  ',
	])('%s counts its pips', (storyAction) => {
		expect(countedPips({ pips: 1.25, storyAction })).toBe(1.25);
	});

	it('keeps a negative and a zero value (zero is a value, not a dash)', () => {
		expect(countedPips({ pips: -5.3, storyAction: 'FrA1-nMR AC' })).toBe(-5.3);
		expect(countedPips({ pips: 0, storyAction: 'FrA1-nMR AC' })).toBe(0);
	});

	it.each([
		'nP-0SP AQH xPip',
		'Blue vGVA xPip',
		'RT pink normal xPip #Set=3',
		'preAQ',
		'regSVA',
		'nMRE-Landing',
		'cMCE-Landing',
		'cMCE',
		'ShadowBlue VA1 #Set=1',
		'FSP',
		'story',
	])('%s counts no pips', (storyAction) => {
		expect(countedPips({ pips: 1.25, storyAction })).toBeNull();
	});

	it('a FrA record with null pips and a record with a null action count nothing', () => {
		expect(countedPips({ pips: null, storyAction: 'FrA1-nMR AC' })).toBeNull();
		expect(countedPips({ pips: 1.25, storyAction: null })).toBeNull();
		expect(countedPips({ pips: null, storyAction: null })).toBeNull();
	});
});

describe('buildTspLogData: an xPip record opens a window, a FrA record counts', () => {
	// xPip (RT pink normal) opens the tSP window with 5.10 pips; a FrA AC with -1.30 closes the trade; dePrio ends it.
	const points = [
		sst('02:00', '#tSP-1', 5.1, 'RT pink normal xPip #Set=1'),
		sst('02:30', 'None', -1.3, 'FrA1-nMR AC'),
		sst('03:00', '#dePrio', null, 'cMCE'),
	];
	const data = build([], points);

	it('lists the xPip record with its status and a dash, and counts the FrA record', () => {
		expect(data.rows.map((row) => row.hhmm)).toEqual(['02:00', '02:30', '03:00']);
		const open = data.rows[0];
		expect(open?.action).toBe('RT pink normal xPip #Set=1');
		expect(open?.statuses).toEqual(['#tSP-1']);
		expect(open?.pipsCentis).toBeNull();
		expect(open?.minutePipsCentis).toBeNull();
		expect(pipsOf(data.rows)).toEqual([null, -130, null]);
	});

	it('the day Total pips, the KPI and the group-free sum hold the FrA pips only', () => {
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(-130);
		expect(tspLogKpis(data, data.rows, false).totalPipsCentis).toBe(-130);
	});

	it('a window whose records are all xPip has a Total pips row with a dash, never 0', () => {
		const onlyXpip = build(
			[],
			[
				sst('02:00', '#tSP-1', 5.1, 'Blue vGVA xPip'),
				sst('02:10', 'None', 2.2, 'nP-0SP AQH xPip'),
				sst('03:00', '#dePrio', null, 'cMCE'),
			],
		);
		expect(onlyXpip.rows).toHaveLength(3);
		expect(pipsOf(onlyXpip.rows)).toEqual([null, null, null]);
		const totals = dayTotalsOf(onlyXpip.rows);
		expect(totals).toHaveLength(1);
		expect(totals[0]?.pipsCentis).toBeNull();
		expect(tspLogKpis(onlyXpip, onlyXpip.rows, false).totalPipsCentis).toBeNull();
	});

	it('the search does not find the pips of an xPip record', () => {
		expect(applyTspFilters(data.rows, { ...NO_FILTER, q: '5.10' })).toHaveLength(0);
		expect(applyTspFilters(data.rows, { ...NO_FILTER, q: '-1.30' })).toHaveLength(1);
	});
});

describe('buildTspLogData: xPip and FrA in the same chart-minute', () => {
	const AT = '02:10';
	const points = () => [
		sst('02:00', '#tSP-1', null, 'Blue vGVA xPip'),
		sst(AT, 'None', 3.1, 'nP-0SP AQH xPip'),
		sst(AT, 'None', 0.6, 'FrA1-nMR AC'),
		sst('03:00', '#dePrio', null, 'cMCE'),
	];

	it('pipeline row: the minute carries only the FrA pips', () => {
		const data = build(
			[{ id: 'peth#0', cells: { time: `${T} ${AT}:00`, MC_id: 'm', MR: '', action: 'a' } }],
			points(),
		);
		const row = data.rows.find((entry) => entry.id === 'peth#0');
		expect(row?.pipsCentis).toBe(60);
		expect(row?.minutePipsCentis).toBe(60);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
	});

	it('sst-built rows: the xPip row shows a dash, the FrA row 0.60, total 0.60', () => {
		const data = build([], points());
		const minute = data.rows.filter((row) => row.hhmm === AT);
		expect(minute.map((row) => [row.action, row.pipsCentis])).toEqual([
			['nP-0SP AQH xPip', null],
			['FrA1-nMR AC', 60],
		]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
	});

	it('an xPip record with the same aq_num and pips as a FrA record does not hide or double it', () => {
		const data = build(
			[],
			[
				sst('02:00', '#tSP-1', null, 'Blue vGVA xPip'),
				sst(AT, 'None', 0.6, 'regSVA'),
				sst(AT, 'None', 0.6, 'FrA2-nMR AC'),
				sst('03:00', '#dePrio', null, 'cMCE'),
			],
		);
		expect(pipsOf(data.rows.filter((row) => row.hhmm === AT))).toEqual([null, 60]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
	});
});

describe('buildTspLogData: the sst-built row path (no pipeline row)', () => {
	// A record with raw pips and no pipeline row is still listed as a row (unchanged); an xPip one shows a dash.
	const data = build(
		[],
		[
			sst('02:00', '#tSP-1', null, 'FrA1-nMR AO'),
			sst('02:20', 'None', 2.5, 'preAQ'),
			sst('03:00', '#dePrio', null, 'cMCE'),
		],
	);
	const pre = data.rows.find((row) => row.action === 'preAQ');

	it('lists the preAQ record as an sst-built row with a dash', () => {
		expect(pre).toMatchObject({
			origin: 'sst',
			hhmm: '02:20',
			pipsCentis: null,
			minutePipsCentis: null,
			minuteKey: null,
			brokerPipsCentis: null,
		});
	});

	it('its pips are not in the search text and not in any total', () => {
		expect(pre?.haystack).not.toContain('2.50');
		expect(applyTspFilters(data.rows, { ...NO_FILTER, q: '2.50' })).toHaveLength(0);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBeNull();
	});
});
