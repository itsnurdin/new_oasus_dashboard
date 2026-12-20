import { describe, expect, it } from 'vitest';
import { toTspLogCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';
import { formatCentis, sumCentis, toCentis } from '@/app/(dashboard)/tsp-log/_lib/pips';
import {
	applyTspFilters,
	buildTspLogData,
	dayTotalsOf,
	filterTspRows,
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
import type { ChartId } from '@/config/charts';
import { pipelineColumnsOf } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';

const EMPTY = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;
const NO_PREZONE = createPrezoneIndex([]);
const NO_FILTER = { kind: 'all', q: '', hidden: [] } as const;

function row(chart: ChartId, index: number, cells: Partial<Record<string, string>>): PipelineRow {
	return { id: `${chart}#${index}`, cells: { time: '', MC_id: '', MR: '', ...cells } };
}

/**
 * D62 (operator 2026-12-21): the TSP Log counts and shows the pips of the FrA records only. A record that carries pips
 * and no explicit story action is therefore a FrA close here, so the pips / total / event tests keep their meaning;
 * a record without pips keeps the generic 'story' action. A test about a non-FrA record passes its action explicitly.
 */
const FRA_ACTION = 'FrA1-cMR AC';

let nextId = 100;
function sst(
	chart: ChartId,
	clock: string,
	status: string | null,
	pips: number | null = null,
	storyAction?: string | null,
	aqNum: number | null = null,
): SstPoint {
	return {
		id: nextId++,
		chart,
		timestamp: `${clock.replace(' ', 'T')}:00+00:00`,
		status,
		pips,
		aqNum,
		storyAction:
			storyAction === undefined ? (pips === null ? 'story' : FRA_ACTION) : storyAction,
	};
}

const D8 = { from: '2026-09-08', to: '2026-09-08' };
const build = (byChart: Record<ChartId, PipelineRow[]>, points: SstPoint[], range = D8) =>
	buildTspLogData(byChart, NO_PREZONE, range, points);
const ids = (rows: readonly TspLogRow[]) => rows.map((entry) => entry.id);

describe('pips arithmetic (integers of 1/100 pip)', () => {
	it('0.1 + 0.2 is exactly 0.30 and negatives keep the minus', () => {
		const sum = sumCentis([toCentis(0.1), toCentis(0.2)]);
		expect(sum).toBe(30);
		expect(formatCentis(sum ?? 0)).toBe('0.30');
		expect(formatCentis(toCentis(-0.35))).toBe('-0.35');
		expect(formatCentis(-5)).toBe('-0.05');
		expect(formatCentis(0)).toBe('0.00');
		expect(formatCentis(840)).toBe('8.40');
	});

	it('an all-null sum is null (a dash), never 0', () => {
		expect(sumCentis([null, null])).toBeNull();
		expect(sumCentis([])).toBeNull();
		expect(sumCentis([null, 0])).toBe(0);
	});

	it('survives float noise of a long sum (1.1 x 3, 4.35 + 4.35)', () => {
		expect(sumCentis([1.1, 1.1, 1.1].map(toCentis))).toBe(330);
		expect(toCentis(4.35)).toBe(435);
		expect(toCentis(8.9)).toBe(890);
		expect(toCentis(-1.7)).toBe(-170);
	});
});

describe('buildTspLogData: which rows are listed', () => {
	const byChart = {
		...EMPTY,
		peth: [
			row('peth', 0, { time: '2026-09-08 01:00:00', MC_id: 'a', action: 'before' }),
			row('peth', 1, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'open' }),
			row('peth', 2, { time: '2026-09-08 02:30:00', MC_id: 'a', EntryType: 'BA(c)' }),
			row('peth', 3, { time: '2026-09-08 03:00:00', MC_id: 'a', ExitType: 'MCEND-x' }),
			row('peth', 4, { time: '2026-09-08 05:00:00', MC_id: 'b', action: 'after' }),
		],
	};
	const points = [
		sst('peth', '2026-09-08 02:00', '#tSP-1', 5.1),
		sst('peth', '2026-09-08 03:00', '#dePrio'),
	];
	const data = build(byChart, points);

	it('lists only the transaction rows inside the window, boundaries inclusive', () => {
		expect(ids(data.rows)).toEqual(['peth#1', 'peth#2', 'peth#3']);
		expect(data.windows).toHaveLength(1);
	});

	it('says how many transactions of the range are outside every window', () => {
		expect(data.transactionCount).toBe(5);
		expect(data.outsideWindows).toBe(2);
	});

	it('carries the status of the boundary minute and the minute pips, verbatim', () => {
		const open = data.rows.find((entry) => entry.id === 'peth#1');
		const close = data.rows.find((entry) => entry.id === 'peth#3');
		const inside = data.rows.find((entry) => entry.id === 'peth#2');
		expect(open?.statuses).toEqual(['#tSP-1']);
		expect(open?.pipsCentis).toBe(510);
		expect(close?.statuses).toEqual(['#dePrio']);
		expect(close?.pipsCentis).toBeNull();
		expect(inside?.statuses).toEqual([]);
		expect(inside?.pipsCentis).toBeNull();
	});

	it('names the chart, the trading day, the full ET time and the window in the ref', () => {
		const open = data.rows.find((entry) => entry.id === 'peth#1');
		expect(open?.ref).toContain('peth · 7-8 Sep · 2026-09-08 02:00 ET');
		expect(open?.ref).toContain('tSP window 02:00-03:00 ET');
		expect(open?.tradingDay).toBe('2026-09-08');
		expect(open?.origin).toBe('pipeline');
	});

	it('lists nothing for an eGVA holder and counts every transaction as outside', () => {
		const egva = build(byChart, [
			sst('peth', '2026-09-08 02:00', 'eGVA #tSP-1', 5.1),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
		]);
		expect(egva.rows).toEqual([]);
		expect(egva.windows).toEqual([]);
		expect(egva.outsideWindows).toBe(5);
	});

	it('a #tSP-N #shadowVoid holder is listed', () => {
		const shadow = build(byChart, [
			sst('peth', '2026-09-08 02:00', '#tSP-1 #shadowVoid', 5.1),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
		]);
		expect(ids(shadow.rows)).toEqual(['peth#1', 'peth#2', 'peth#3']);
	});

	it('without a dePrio the window runs to the end of the trading day and is marked', () => {
		const open = build(byChart, [sst('peth', '2026-09-08 02:30', '#tSP-1', 1)]);
		expect(ids(open.rows)).toEqual(['peth#2', 'peth#3', 'peth#4']);
		expect(open.windows[0]?.closedBy).toBe('day-end');
		expect(open.rows[0]?.ref).toContain('open at day end');
	});

	it('does not touch the pipeline-only API: buildTspData rows are the baseline', () => {
		expect(data.pipelineRowCount).toBe(5);
	});
});

describe('buildTspLogData: boundary records without a pipeline row', () => {
	it('shows the opening and the closing sst record as rows built from the record', () => {
		const open = sst('pbtc', '2026-09-08 02:00', '#tSP-3', 18.1, 'Blue vGVA xPip');
		const close = sst('pbtc', '2026-09-08 04:48', '#dePrio', null, 'cMCE');
		const data = build(EMPTY, [open, close]);
		expect(ids(data.rows)).toEqual([`sst#${open.id}`, `sst#${close.id}`]);
		const first = data.rows[0];
		expect(first).toMatchObject({
			origin: 'sst',
			chart: 'pbtc',
			action: 'Blue vGVA xPip',
			hhmm: '02:00',
			date: '2026-09-08',
			statuses: ['#tSP-3'],
			// D62: a Blue vGVA xPip record keeps its row and status but contributes no pips (a dash).
			pipsCentis: null,
			tradingDay: '2026-09-08',
			kind: '',
			grey: false,
		});
		expect(first?.ref).toContain('pbtc · 7-8 Sep · 2026-09-08 02:00 ET');
		expect(first?.ref).toContain('sst record');
		expect(first?.time).toBe('2026-09-08 02:00:00');
		expect(data.rows[1]?.pipsCentis).toBeNull();
	});

	it('an interior sst record with pips and no pipeline row is listed too, one without pips is not', () => {
		const withPips = sst('peth', '2026-09-08 03:00', 'None', 2.5, 'preAQ');
		const without = sst('peth', '2026-09-08 03:10', 'None', null, 'FSP');
		const data = build(EMPTY, [
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
			withPips,
			without,
			sst('peth', '2026-09-08 04:00', '#dePrio'),
		]);
		expect(data.rows.map((entry) => entry.hhmm)).toEqual(['02:00', '03:00', '04:00']);
		expect(data.rows[1]?.statuses).toEqual([]);
		// D62: the preAQ record (raw pips 2.5, no pipeline row) is still listed as a row, but shows a dash.
		expect(data.rows[1]?.pipsCentis).toBeNull();
	});

	it('the status "None" is no token: it is not listed as a status', () => {
		const data = build(EMPTY, [
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
			sst('peth', '2026-09-08 02:00', 'None', 1),
		]);
		expect(data.rows[0]?.statuses).toEqual(['#tSP-1']);
	});
});

describe('buildTspLogData: pips of a minute are counted once', () => {
	it('sums the sst pips of the same chart and minute (decimal safe, negatives)', () => {
		const data = build(
			{ ...EMPTY, peth: [row('peth', 0, { time: '2026-09-08 02:00:00', action: 'a' })] },
			[
				sst('peth', '2026-09-08 02:00', '#tSP-1', 0.1),
				sst('peth', '2026-09-08 02:00', 'None', 0.2),
				sst('peth', '2026-09-08 02:00', 'None', -0.35),
				sst('pbtc', '2026-09-08 02:00', 'None', 9),
			],
		);
		expect(data.rows).toHaveLength(1);
		expect(data.rows[0]?.pipsCentis).toBe(-5);
	});

	it('two pipeline rows of one chart-minute: the first carries the pips, the second a dash', () => {
		const data = build(
			{
				...EMPTY,
				peth: [
					row('peth', 0, { time: '2026-09-08 02:00:00', action: 'a' }),
					row('peth', 1, { time: '2026-09-08 02:00:00', EntryType: 'E' }),
				],
			},
			[sst('peth', '2026-09-08 02:00', '#tSP-1', 5.1)],
		);
		expect(data.rows.map((entry) => entry.pipsCentis)).toEqual([510, null]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(510);
	});
});

describe('buildTspLogData: one count per event (operator 2026-12-15, "Satu kali per event")', () => {
	const AT = '2026-09-08 02:08';
	const triplet = () => [
		sst('peth', AT, '#tSP-1', 8.4, 'cMCE', 8.4),
		sst('peth', AT, 'None', 0.6, 'FrA2-nMR AC', 0.6),
		sst('peth', AT, 'None', 0.6, 'cMCE-Landing', 0.6),
		sst('peth', AT, 'None', 0.6, 'regSVA', 0.6),
	];
	// The same event stored as two FrA records (same chart-minute, aq_num and pips): the dedupe among counted records.
	const fraCopies = () => [
		sst('peth', AT, '#tSP-1', 0.6, 'FrA2-nMR AC', 0.6),
		sst('peth', AT, 'None', 0.6, 'FrA2-cMR AC', 0.6),
	];

	it('pipeline row: the minute sum counts rows with the same aq_num and pips once', () => {
		const data = build(
			{ ...EMPTY, peth: [row('peth', 0, { time: '2026-09-08 02:08:00', action: 'a' })] },
			triplet(),
		);
		// D62: only the FrA2-nMR AC record counts (0.60); the cMCE 8.40 and the Landing / regSVA copies are xPip-type rows.
		expect(data.rows[0]?.pipsCentis).toBe(60);
		expect(data.rows[0]?.minutePipsCentis).toBe(60);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
	});

	it('pipeline row: two FrA records with the same aq_num and pips count once', () => {
		const data = build(
			{ ...EMPTY, peth: [row('peth', 0, { time: '2026-09-08 02:08:00', action: 'a' })] },
			fraCopies(),
		);
		expect(data.rows[0]?.pipsCentis).toBe(60);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
	});

	it('sst-built rows: only the FrA row of the triplet shows 0.60, the xPip-type rows a dash, total = shown rows', () => {
		const data = build(EMPTY, triplet());
		// D62: the cMCE 8.40 (was the first row) and the Landing / regSVA copies carry no pips any more.
		expect(data.rows.map((entry) => entry.pipsCentis)).toEqual([null, 60, null, null]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
		const kpi = tspLogKpis(data, data.rows, false);
		expect(kpi.totalPipsCentis).toBe(60);
		expect(
			groupTspRows(data.rows).reduce(
				(sum, g) => sum + (sumCentis(g.rows.map((r) => r.pipsCentis)) ?? 0),
				0,
			),
		).toBe(60);
	});

	it('sst-built rows: of two FrA records of one event the first shows 0.60, the copy a dash, total = shown rows', () => {
		const data = build(EMPTY, fraCopies());
		expect(data.rows.map((entry) => entry.pipsCentis)).toEqual([60, null]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(60);
		expect(tspLogKpis(data, data.rows, false).totalPipsCentis).toBe(60);
	});

	it('equal pips with a different aq_num both count', () => {
		const data = build(EMPTY, [
			sst('peth', AT, '#tSP-1', 0.6, FRA_ACTION, 0.6),
			sst('peth', AT, 'None', 0.6, FRA_ACTION, 1.2),
		]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(120);
		const piped = build(
			{ ...EMPTY, peth: [row('peth', 0, { time: '2026-09-08 02:08:00', action: 'a' })] },
			[
				sst('peth', AT, '#tSP-1', 0.6, FRA_ACTION, 0.6),
				sst('peth', AT, 'None', 0.6, FRA_ACTION, 1.2),
			],
		);
		expect(piped.rows[0]?.pipsCentis).toBe(120);
	});

	it('a null aq_num is its own value: two null-aq rows with equal pips dedupe, null and 0.6 do not', () => {
		const data = build(EMPTY, [
			sst('peth', AT, '#tSP-1', 0.6, FRA_ACTION, null),
			sst('peth', AT, 'None', 0.6, FRA_ACTION, null),
			sst('peth', AT, 'None', 0.6, FRA_ACTION, 0.6),
		]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(120);
	});

	it('rows with null pips never count and a different minute or chart does not dedupe', () => {
		const data = build(EMPTY, [
			sst('peth', '2026-09-08 02:00', '#tSP-1', 0.6, FRA_ACTION, 0.6),
			sst('peth', '2026-09-08 02:01', 'None', 0.6, FRA_ACTION, 0.6),
			sst('peth', '2026-09-08 02:01', 'None', null, FRA_ACTION, 0.6),
		]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(120);
	});

	it('the kind filter / search keep the pips of the event on the first SHOWN row', () => {
		const data = build(EMPTY, fraCopies());
		const shown = applyTspFilters(data.rows, { ...NO_FILTER, q: 'fra2-cmr' });
		expect(shown).toHaveLength(1);
		expect(shown[0]?.pipsCentis).toBe(60);
		expect(dayTotalsOf(shown)[0]?.pipsCentis).toBe(60);
	});

	it('D62: a search that keeps only the regSVA row of the triplet shows no pips (the FrA row is hidden)', () => {
		const data = build(EMPTY, triplet());
		const shown = applyTspFilters(data.rows, { ...NO_FILTER, q: 'regsva' });
		expect(shown).toHaveLength(1);
		expect(shown[0]?.pipsCentis).toBeNull();
		expect(dayTotalsOf(shown)[0]?.pipsCentis).toBeNull();
	});
});

describe('buildTspLogData: two charts, several windows, trading-day boundary', () => {
	it('lists the windows of two charts on one day and several windows of one chart', () => {
		const data = build(
			{
				...EMPTY,
				peth: [
					row('peth', 0, { time: '2026-09-08 01:00:00', MC_id: 'a', action: 'w1' }),
					row('peth', 1, { time: '2026-09-08 05:00:00', MC_id: 'b', action: 'w2' }),
				],
				pbtc: [row('pbtc', 0, { time: '2026-09-08 01:30:00', MC_id: 'c', action: 'x' })],
			},
			[
				sst('peth', '2026-09-08 01:00', '#tSP-1', 1),
				sst('peth', '2026-09-08 02:00', '#dePrio'),
				sst('peth', '2026-09-08 05:00', '#tSP-2', 2),
				sst('peth', '2026-09-08 06:00', '#dePrio'),
				sst('pbtc', '2026-09-08 01:30', '#tSP-1', 3),
			],
		);
		expect(data.windows).toHaveLength(3);
		const total = dayTotalsOf(data.rows);
		expect(total).toHaveLength(1);
		expect(total[0]).toMatchObject({
			day: '2026-09-08',
			windows: 3,
			rows: data.rows.length,
			pipsCentis: 600,
			openAtDayEnd: 1,
		});
	});

	it('a window never crosses 17:00: the row at 17:00 of the next trading day is not listed', () => {
		const data = build(
			{
				...EMPTY,
				peth: [
					row('peth', 0, { time: '2026-09-08 16:00:00', MC_id: 'a', action: 'in' }),
					row('peth', 1, { time: '2026-09-08 17:00:00', MC_id: 'b', action: 'next-day' }),
				],
			},
			[
				sst('peth', '2026-09-08 16:00', '#tSP-1', 1),
				sst('peth', '2026-09-08 17:00', '#dePrio'),
			],
			{ from: '2026-09-08', to: '2026-09-09' },
		);
		expect(ids(data.rows)).toContain('peth#0');
		expect(ids(data.rows)).not.toContain('peth#1');
		// The 17:00 dePrio record has no open window of its own trading day: nothing is listed for it.
		expect(data.rows.every((entry) => entry.tradingDay === '2026-09-08')).toBe(true);
	});

	it('every row is booked on the trading day of its clock, one total per day with rows', () => {
		const data = build(
			{
				...EMPTY,
				peth: [
					row('peth', 0, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'd8' }),
					row('peth', 1, { time: '2026-09-10 02:00:00', MC_id: 'b', action: 'd10' }),
				],
			},
			[
				sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
				sst('peth', '2026-09-10 02:00', '#tSP-1', 2),
			],
			{ from: '2026-09-08', to: '2026-09-10' },
		);
		const totals = dayTotalsOf(data.rows);
		expect(totals.map((entry) => entry.day)).toEqual(['2026-09-08', '2026-09-10']);
		expect(totals.map((entry) => entry.pipsCentis)).toEqual([100, 200]);
		// 2026-09-09 has no row: no total row for it.
		expect(totals.some((entry) => entry.day === '2026-09-09')).toBe(false);
	});

	it.each([
		['EDT day (-04:00)', '2026-09-08'],
		['EST day (-05:00)', '2026-11-24'],
	])('builds the same shape on an %s', (_name, day) => {
		const data = build(
			{
				...EMPTY,
				peth: [row('peth', 0, { time: `${day} 02:00:00`, MC_id: 'a', action: 'x' })],
			},
			[sst('peth', `${day} 02:00`, '#tSP-1', 8.4), sst('peth', `${day} 03:00`, '#dePrio')],
			{ from: day, to: day },
		);
		expect(data.rows.map((entry) => [entry.hhmm, entry.pipsCentis])).toEqual([
			['02:00', 840],
			['03:00', null],
		]);
		expect(dayTotalsOf(data.rows)[0]?.pipsCentis).toBe(840);
	});
});

describe('filters change what the total says', () => {
	const data = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:00:00', MC_id: 'a', EntryType: 'E' }),
				row('peth', 1, { time: '2026-09-08 03:00:00', MC_id: 'a', ExitType: 'X' }),
			],
			pbtc: [row('pbtc', 0, { time: '2026-09-08 02:30:00', MC_id: 'b', action: 'zzz' })],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 5),
			sst('peth', '2026-09-08 03:00', '#dePrio', 1),
			sst('pbtc', '2026-09-08 02:30', '#tSP-1', 7),
		],
	);
	const totalOf = (rows: readonly TspLogRow[]) => dayTotalsOf(rows)[0]?.pipsCentis;

	it('the unfiltered total is the sum of every listed row', () => {
		expect(totalOf(data.rows)).toBe(1300);
	});

	it('the pair filter, the kind filter and the search each change the total', () => {
		expect(totalOf(filterTspRows(data.rows, { ...NO_FILTER, hidden: ['pbtc'] }))).toBe(600);
		expect(totalOf(filterTspRows(data.rows, { ...NO_FILTER, kind: 'exit' }))).toBe(100);
		expect(totalOf(filterTspRows(data.rows, { ...NO_FILTER, q: 'pbtc' }))).toBe(700);
	});

	it('the search finds a status and a pips value', () => {
		expect(filterTspRows(data.rows, { ...NO_FILTER, q: '#dePrio' })).toHaveLength(1);
		expect(filterTspRows(data.rows, { ...NO_FILTER, q: '7.00' })).toHaveLength(1);
	});

	it('a fully filtered day has no total row', () => {
		expect(dayTotalsOf(filterTspRows(data.rows, { ...NO_FILTER, q: 'no-such-text' }))).toEqual(
			[],
		);
	});
});

describe('list items: total rows', () => {
	const two = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'a' }),
				row('peth', 1, { time: '2026-09-08 03:00:00', MC_id: 'a', action: 'b' }),
				row('peth', 2, { time: '2026-09-09 02:00:00', MC_id: 'b', action: 'c' }),
			],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1.1),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
			sst('peth', '2026-09-09 02:00', '#tSP-1', 2.2),
		],
		{ from: '2026-09-08', to: '2026-09-09' },
	);
	const kinds = (items: readonly TspLogItem[]) =>
		items.map((item) => (item.type === 'total' ? `total:${item.total.day}` : item.type));

	it('asc: the total of a day is the last item of its block, before the next day starts', () => {
		const items = flatLogItems(sortTspRows(two.rows, 'asc'), 'asc');
		expect(kinds(items)).toEqual([
			'sep',
			'row',
			'row',
			'total:2026-09-08',
			'sep',
			'row',
			'total:2026-09-09',
		]);
		const first = items.find((item) => item.type === 'total');
		expect(first?.type === 'total' && first.total).toMatchObject({
			label: '7-8 Sep',
			rows: 2,
			windows: 1,
			pipsCentis: 110,
		});
	});

	it('desc: the total is the first item of the day block, so it still reads as the end of the day', () => {
		const items = flatLogItems(sortTspRows(two.rows, 'desc'), 'desc');
		expect(kinds(items)).toEqual([
			'total:2026-09-09',
			'sep',
			'row',
			'total:2026-09-08',
			'sep',
			'row',
			'row',
		]);
	});

	it('a window opened after midnight keeps one total for the trading day across two ET dates', () => {
		const across = build(
			{
				...EMPTY,
				peth: [
					row('peth', 0, { time: '2026-09-07 23:30:00', MC_id: 'a', action: 'pre' }),
					row('peth', 1, { time: '2026-09-08 00:30:00', MC_id: 'a', action: 'post' }),
				],
			},
			[
				sst('peth', '2026-09-07 23:30', '#tSP-1', 1),
				sst('peth', '2026-09-08 00:30', '#dePrio'),
			],
		);
		const items = flatLogItems(sortTspRows(across.rows, 'asc'), 'asc');
		expect(kinds(items)).toEqual(['sep', 'row', 'sep', 'row', 'total:2026-09-08']);
	});

	it('grouped: each group keeps its rows and the day totals close the list, ordered by day', () => {
		const groups = groupTspRows(sortTspRows(two.rows, 'asc'));
		const asc = groupedLogItems(groups, new Set(), two.rows, 'asc');
		expect(kinds(asc)).toEqual([
			'group',
			'row',
			'row',
			'group',
			'row',
			'total:2026-09-08',
			'total:2026-09-09',
		]);
		const desc = groupedLogItems(groups, new Set(), two.rows, 'desc');
		expect(kinds(desc).slice(-2)).toEqual(['total:2026-09-09', 'total:2026-09-08']);
	});

	it('grouped: a collapsed group hides its rows but the totals still count them', () => {
		const groups = groupTspRows(sortTspRows(two.rows, 'asc'));
		const items = groupedLogItems(
			groups,
			new Set(groups.map((group) => group.key)),
			two.rows,
			'asc',
		);
		expect(kinds(items)).toEqual(['group', 'group', 'total:2026-09-08', 'total:2026-09-09']);
		const total = items.find((item) => item.type === 'total');
		expect(total?.type === 'total' && total.total.rows).toBe(2);
	});
});

describe('tspLogKpis', () => {
	const data = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 01:00:00', MC_id: 'a', action: 'outside' }),
				row('peth', 1, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'in' }),
			],
			pbtc: [row('pbtc', 0, { time: '2026-09-08 04:00:00', MC_id: 'b', action: 'open-end' })],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 5.5),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
			sst('pbtc', '2026-09-08 04:00', '#tSP-2', -2.25),
		],
	);

	it('counts windows, open-at-day-end windows, total pips and the transactions outside', () => {
		const kpis = tspLogKpis(data, data.rows, false);
		expect(kpis).toMatchObject({
			windows: 2,
			openAtDayEnd: 1,
			shown: data.rows.length,
			total: data.rows.length,
			outsideWindows: 1,
			transactionCount: 3,
			totalPipsCentis: 325,
			days: 1,
		});
		expect(kpis.last).toMatchObject({ chart: 'pbtc' });
	});

	it('follows the shown rows: hiding a chart drops its window and its pips', () => {
		const shown = filterTspRows(data.rows, { ...NO_FILTER, hidden: ['pbtc'] });
		const kpis = tspLogKpis(data, shown, true);
		expect(kpis).toMatchObject({
			windows: 1,
			openAtDayEnd: 0,
			totalPipsCentis: 550,
			filtered: true,
		});
	});

	it('an empty selection has no total (a dash), not 0', () => {
		const kpis = tspLogKpis(data, [], true);
		expect(kpis.totalPipsCentis).toBeNull();
		expect(kpis.windows).toBe(0);
	});
});

describe('toTspLogCsv', () => {
	const data = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, {
					time: '2026-09-08 02:00:00',
					MC_id: 'a',
					action: '=cmd,"x"',
					crossnum: '7',
				}),
			],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 8.4),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
		],
	);
	const columns = pipelineColumnsOf(['time', 'crossnum', 'MR', 'MC_id', 'action'], {
		variant: 'tsp-log',
	});
	const items = flatLogItems(sortTspRows(data.rows, 'asc'), 'asc');
	const csv = toTspLogCsv(columns, items);
	const lines = csv.trimEnd().split('\r\n');

	it('has the table columns: Tag, Chart, then the tsp-log columns, no CrossNum, with Kind, Status, Pips and the broker order column (no Broker pips, D70)', () => {
		const header = lines[0]?.split(',') ?? [];
		expect(header.slice(0, 8)).toEqual([
			'Tag',
			'Chart',
			'Time',
			'Kind',
			'Status',
			'Pips',
			'Side (read)',
			'Broker order',
		]);
		expect(header).not.toContain('Broker pips');
		expect(header).not.toContain('CrossNum');
		expect(header).toContain('Action');
	});

	it('writes the rows verbatim with the quoting rules unchanged (formula guard, quotes)', () => {
		expect(lines[1]).toContain('peth');
		expect(lines[1]).toContain('2026-09-08 02:00:00');
		expect(lines[1]).toContain('#tSP-1');
		expect(lines[1]).toContain('8.40');
		expect(lines[1]).toContain('"\'=cmd,""x"""');
		expect(csv.endsWith('\r\n')).toBe(true);
	});

	it('adds one Total pips row per trading day after its rows', () => {
		const total = lines.at(-1)?.split(',') ?? [];
		expect(total[0]).toBe('Total pips');
		expect(lines.filter((line) => line.startsWith('Total pips'))).toHaveLength(1);
		expect(lines.at(-1)).toContain('7-8 Sep (2026-09-08)');
		expect(lines.at(-1)).toContain('8.40');
		expect(lines.at(-1)).toContain('1 window, 2 rows');
	});

	it('leaves the date separators out of the file', () => {
		expect(lines).toHaveLength(1 + 2 + 1);
	});
});

describe('applyTspFilters: the minute pips follow the first row that survives the filter', () => {
	const shared = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'only-action' }),
				row('peth', 1, { time: '2026-09-08 02:00:00', MC_id: 'a', EntryType: 'BA(c)' }),
				row('peth', 2, { time: '2026-09-08 02:00:00', MC_id: 'a', ExitType: 'MCEND-x' }),
			],
		},
		[sst('peth', '2026-09-08 02:00', '#tSP-1', 5.1)],
	);

	it('unfiltered, the first row of the minute carries the pips and the others a dash', () => {
		const rows = applyTspFilters(shared.rows, NO_FILTER);
		expect(rows.map((entry) => entry.pipsCentis)).toEqual([510, null, null]);
	});

	it('kind Entry: the entry row carries the minute pips, the total still counts them', () => {
		const rows = applyTspFilters(shared.rows, { ...NO_FILTER, kind: 'entry' });
		expect(ids(rows)).toEqual(['peth#1']);
		expect(rows[0]?.pipsCentis).toBe(510);
		expect(dayTotalsOf(rows)[0]?.pipsCentis).toBe(510);
	});

	it('kind Exit and a search that keeps only the last row do the same', () => {
		expect(applyTspFilters(shared.rows, { ...NO_FILTER, kind: 'exit' })[0]?.pipsCentis).toBe(
			510,
		);
		expect(applyTspFilters(shared.rows, { ...NO_FILTER, q: 'mcend' })[0]?.pipsCentis).toBe(510);
	});

	it('the minute pips are never counted twice when two rows survive', () => {
		const rows = applyTspFilters(shared.rows, { ...NO_FILTER, q: 'a' });
		const total = dayTotalsOf(rows)[0]?.pipsCentis;
		expect(total).toBe(510);
	});

	it('does not touch the data it was given (immutable)', () => {
		applyTspFilters(shared.rows, { ...NO_FILTER, kind: 'entry' });
		expect(shared.rows.map((entry) => entry.pipsCentis)).toEqual([510, null, null]);
	});

	it('a hidden chart drops its pips; another chart keeps its own', () => {
		const two = build(
			{
				...EMPTY,
				peth: [row('peth', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				pbtc: [row('pbtc', 0, { time: '2026-09-08 02:00:00', action: 'b' })],
			},
			[
				sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
				sst('pbtc', '2026-09-08 02:00', '#tSP-1', 2),
			],
		);
		const rows = applyTspFilters(two.rows, { ...NO_FILTER, hidden: ['peth'] });
		expect(dayTotalsOf(rows)[0]?.pipsCentis).toBe(200);
	});
});

describe('buildTspLogData: a row or record in the minute shared by two windows is listed once', () => {
	// Window 1 closes with #dePrio at 03:00, window 2 opens with #tSP-2 in the same minute.
	const adjacent = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'a' }),
				row('peth', 1, { time: '2026-09-08 03:00:00', MC_id: 'a', action: 'b' }),
				row('peth', 2, { time: '2026-09-08 04:00:00', MC_id: 'a', action: 'c' }),
			],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
			sst('peth', '2026-09-08 03:00', '#dePrio'),
			sst('peth', '2026-09-08 03:00', '#tSP-2', 2),
			sst('peth', '2026-09-08 04:00', '#dePrio'),
		],
	);

	it('lists the pipeline row of the shared minute once, in the first window', () => {
		expect(adjacent.windows).toHaveLength(2);
		expect(ids(adjacent.rows).filter((id) => id === 'peth#1')).toHaveLength(1);
		expect(new Set(ids(adjacent.rows)).size).toBe(adjacent.rows.length);
		expect(adjacent.rows.find((entry) => entry.id === 'peth#1')?.windowKey).toBe(
			adjacent.windows[0]?.key,
		);
	});

	it('never counts a transaction twice as inside, and the pips of the minute once', () => {
		expect(adjacent.transactionCount).toBe(3);
		expect(adjacent.outsideWindows).toBe(0);
		// 1.00 (02:00) + 2.00 (03:00, once) = 3.00
		expect(dayTotalsOf(adjacent.rows)[0]?.pipsCentis).toBe(300);
	});

	it('an sst-built row of the shared minute is listed once too', () => {
		const lone = build(EMPTY, [
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
			sst('peth', '2026-09-08 03:00', '#dePrio', 0.5),
			sst('peth', '2026-09-08 03:00', '#tSP-2', 2),
			sst('peth', '2026-09-08 04:00', '#dePrio'),
		]);
		expect(new Set(ids(lone.rows)).size).toBe(lone.rows.length);
		expect(dayTotalsOf(lone.rows)[0]?.pipsCentis).toBe(350);
	});
});

describe('buildTspLogData: a transaction row with an unparseable clock', () => {
	const odd = build(
		{
			...EMPTY,
			peth: [
				row('peth', 0, { time: 'not-a-time', MC_id: 'a', action: 'broken' }),
				row('peth', 1, { time: '2026-09-08 09:00:00', MC_id: 'a', action: 'outside' }),
				row('peth', 2, { time: '2026-09-08 02:00:00', MC_id: 'a', action: 'in' }),
			],
		},
		[sst('peth', '2026-09-08 02:00', '#tSP-1', 1), sst('peth', '2026-09-08 03:00', '#dePrio')],
	);

	it('is counted on its own, not as outside the windows', () => {
		expect(odd.transactionCount).toBe(3);
		expect(odd.unparsedClockRows).toBe(1);
		expect(odd.outsideWindows).toBe(1);
		expect(odd.rows).toHaveLength(2);
	});

	it('has no count when every clock parses', () => {
		expect(build(EMPTY, []).unparsedClockRows).toBe(0);
	});
});

describe('day totals name the charts they sum', () => {
	const two = build(
		{
			...EMPTY,
			peth: [row('peth', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
			fxeth: [row('fxeth', 0, { time: '2026-09-08 02:30:00', action: 'b' })],
		},
		[
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
			sst('fxeth', '2026-09-08 02:30', '#tSP-1', 2),
		],
	);

	it('lists the charts of the shown rows in chart order', () => {
		expect(dayTotalsOf(two.rows)[0]?.charts).toEqual(['peth', 'fxeth']);
		expect(
			dayTotalsOf(applyTspFilters(two.rows, { ...NO_FILTER, hidden: ['peth'] }))[0]?.charts,
		).toEqual(['fxeth']);
	});

	it('the aria-label and title say which charts, and that the sum counts one per event', () => {
		const total = dayTotalsOf(two.rows)[0];
		const text = total ? totalRef(total) : '';
		expect(text).toContain('charts: peth, fxeth');
		expect(text).toContain('one count per event (same AQ number and pips in one minute)');
		expect(text).not.toContain('literal');
		expect(text).not.toContain('each count');
	});

	it('says "all six charts" when every chart has a row', () => {
		const all = build(
			{
				...EMPTY,
				peth: [row('peth', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				pbtc: [row('pbtc', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				fxeth: [row('fxeth', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				fxbtc: [row('fxbtc', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				aeth: [row('aeth', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
				abtc: [row('abtc', 0, { time: '2026-09-08 02:00:00', action: 'a' })],
			},
			(['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'] as const).map((chart) =>
				sst(chart, '2026-09-08 02:00', '#tSP-1', 1),
			),
		);
		const total = dayTotalsOf(all.rows)[0];
		expect(total ? totalRef(total) : '').toContain('all six charts');
	});

	it('the CSV total line names the charts in the Chart column', () => {
		const columns = pipelineColumnsOf(['time', 'action'], { variant: 'tsp-log' });
		const csv = toTspLogCsv(columns, flatLogItems(sortTspRows(two.rows, 'asc'), 'asc'));
		const last = csv.trimEnd().split('\r\n').at(-1)?.split(',') ?? [];
		expect(last.slice(0, 2)).toEqual(['Total pips', 'peth fxeth']);
	});
});

describe('tspLogKpis: unparseable clocks', () => {
	it('carries the count of transactions with an unparseable clock', () => {
		const data = build({ ...EMPTY, peth: [row('peth', 0, { time: 'bad', action: 'x' })] }, [
			sst('peth', '2026-09-08 02:00', '#tSP-1', 1),
		]);
		expect(tspLogKpis(data, data.rows, false).unparsedClockRows).toBe(1);
	});
});
