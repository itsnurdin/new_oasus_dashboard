import { describe, expect, it } from 'vitest';
import { orderLabelOf } from '@/app/(dashboard)/tsp-log/_lib/broker-orders';
import { sumCentis } from '@/app/(dashboard)/tsp-log/_lib/pips';
import {
	buildTspLogData,
	dayTotalsOf,
	type TspLogRow,
} from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';
import { type SstPoint, tspWindowsOf } from '@/app/(dashboard)/tsp-log/_lib/tsp-windows';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import type { PipelineRow } from '@/types/pipeline';
import { chartOfSstPair, hasFixtures, pipelineRows } from '../lib/oracle-fixtures';
import sep02 from './fixtures/real-sst-2026-09-02.json';
import nov24 from './fixtures/real-sst-2026-11-24.json';

/**
 * Two REAL trading days of the VM table public.sst (read-only SELECT, 2026-12-14), recorded as fixtures with the
 * expected windows computed by an independent SQL query (window functions, not this code). The fixtures hold the
 * rows of the trading day [D-1 17:00, D 17:00) by their stored clock; `sst.date` is the CALENDAR date of the
 * clock in this table, never the trading day, so the code uses `tradingDayOf(timestamp)`.
 */
interface RealDay {
	readonly tradingDay: string;
	readonly rows: readonly {
		id: number;
		timestamp: string;
		pair: string;
		story_action: string | null;
		status: string | null;
		pips: number | null;
		aq_num: number | null;
	}[];
	readonly expectedWindows: readonly {
		pair: string;
		day: string;
		open: string;
		close: string;
		closedBy: string;
		/** Absent = tSP. */
		kind?: 'tSP' | 'iSP';
		/** One count per (chart, minute, aq_num, pips): the operator rule of 2026-12-15 (independent SQL). */
		pipsCentis: number;
		/** The plain sum of every record, for reference. */
		pipsCentisLiteral: number;
		records: number;
		/** iSP only: the pips with the sign of the InV records flipped. */
		brokerPipsCentis?: number;
	}[];
}

const pointsOf = (day: RealDay): SstPoint[] =>
	day.rows.map((entry) => ({
		id: entry.id,
		chart: chartOfSstPair(entry.pair),
		timestamp: entry.timestamp,
		status: entry.status,
		pips: entry.pips,
		aqNum: entry.aq_num,
		storyAction: entry.story_action,
	}));

/**
 * D62 (operator 2026-12-21): only a FrA record (`FrAn-cMR|nMR AO|AC`, optional `InV ` prefix and `| ...` tail) counts
 * pips in the TSP Log. The `pipsCentis` / `brokerPipsCentis` / `pipsCentisLiteral` of `expectedWindows` in the fixtures
 * were recorded with the previous rule (every record counts) and are left as recorded; the expectation of the tests
 * below is recomputed from the fixture rows with this FrA filter, the same SQL-style "distinct (chart, minute, aq_num,
 * pips)" and, for the iSP broker pips, the sign flipped for an `InV` record.
 */
const FRA_RECORD = /^(?:InV\s+)?FrA\d+-(?:cMR|nMR)\s+(?:AO|AC)\b/;

type ExpectedWindow = RealDay['expectedWindows'][number];

function fraSqlPips(
	day: RealDay,
	window: ExpectedWindow,
): { readonly pips: number | null; readonly broker: number | null } {
	const chart = chartOfSstPair(window.pair);
	const distinct = new Map<string, { centis: number; inverted: boolean }>();
	for (const record of day.rows) {
		const minute = record.timestamp.slice(0, 16).replace('T', ' ');
		if (chartOfSstPair(record.pair) !== chart || minute < window.open || minute > window.close)
			continue;
		if (record.pips === null || record.story_action === null) continue;
		if (!FRA_RECORD.test(record.story_action.trim())) continue;
		const centis = Math.round(record.pips * 100);
		distinct.set(`${minute}|${record.aq_num}|${centis}`, {
			centis,
			inverted: record.story_action.trim().startsWith('InV'),
		});
	}
	const events = [...distinct.values()];
	return {
		pips: sumCentis(events.map((event) => event.centis)),
		broker: sumCentis(
			events.map((event) => (event.inverted ? 0 - event.centis : event.centis)),
		),
	};
}

const NO_ROWS = { peth: [], pbtc: [], fxeth: [], fxbtc: [], aeth: [], abtc: [] } as Record<
	ChartId,
	PipelineRow[]
>;

describe.each([
	['2 Sep 2026 (EDT, 1-2 Sep)', sep02 as RealDay],
	['24 Nov 2026 (EST, 23-24 Nov)', nov24 as RealDay],
])('real sst day %s', (_name, day) => {
	const points = pointsOf(day);
	const range = { from: day.tradingDay, to: day.tradingDay };

	it('finds the windows the SQL query finds (chart, open, close, how it closed)', () => {
		const got = tspWindowsOf(points).map((entry) => ({
			pair: chartOfSstPair(day.rows.find((r) => r.id === entry.openId)?.pair ?? ''),
			day: entry.day,
			open: entry.open,
			close: entry.close,
			closedBy: entry.closedBy,
			kind: entry.kind,
		}));
		const want = day.expectedWindows.map((entry) => ({
			pair: chartOfSstPair(entry.pair),
			day: entry.day,
			open: entry.open,
			close: entry.close,
			closedBy: entry.closedBy,
			kind: entry.kind ?? 'tSP',
		}));
		expect(got).toEqual(want);
	});

	it.each(['tSP', 'iSP'] as const)(
		'the %s Total pips of the day equals the SQL sum of the distinct (minute, aq_num, pips) of the FrA records over its windows (decimal safe)',
		(kind) => {
			const data = buildTspLogData(NO_ROWS, createPrezoneIndex([]), range, points);
			const expected = day.expectedWindows.filter((entry) => (entry.kind ?? 'tSP') === kind);
			const totals = dayTotalsOf(data.rows).filter((entry) => entry.windowKind === kind);
			// One total per trading day AND kind: the tSP total never holds iSP pips.
			expect(totals).toHaveLength(expected.length > 0 ? 1 : 0);
			if (expected.length === 0) return;
			const sums = expected.map((entry) => fraSqlPips(day, entry));
			// null (a dash) when no window of the kind has a FrA record with pips, never 0.
			// D75: an iSP total is the sum with the sign of the InV events inverted; a tSP total is the sum as stored.
			expect(totals[0]?.pipsCentis).toBe(
				sumCentis(sums.map((sum) => (kind === 'iSP' ? sum.broker : sum.pips))),
			);
			expect(totals[0]?.windows).toBe(expected.length);
			if (kind === 'iSP')
				expect(totals[0]?.brokerPipsCentis).toBe(sumCentis(sums.map((sum) => sum.broker)));
		},
	);

	it('lists every record with pips of the window and both boundary records, nothing else', () => {
		const data = buildTspLogData(NO_ROWS, createPrezoneIndex([]), range, points);
		const rowIds = new Set(data.rows.map((entry) => entry.id));
		for (const window of tspWindowsOf(points)) {
			expect(rowIds.has(`sst#${window.openId}`)).toBe(true);
			if (window.closeId !== null) expect(rowIds.has(`sst#${window.closeId}`)).toBe(true);
		}
		const inWindow = (record: SstPoint) =>
			tspWindowsOf(points).some(
				(window) =>
					window.chart === record.chart &&
					record.timestamp.slice(0, 16).replace('T', ' ') >= window.open &&
					record.timestamp.slice(0, 16).replace('T', ' ') <= window.close,
			);
		const expected = points.filter(
			(record) =>
				inWindow(record) &&
				(record.pips !== null ||
					// an order record (FrA AO / AC) of a window is listed even without pips (D-51 E2)
					orderLabelOf(record.storyAction) !== null ||
					tspWindowsOf(points).some(
						(window) => window.openId === record.id || window.closeId === record.id,
					)),
		);
		expect(data.rows).toHaveLength(expected.length);
	});
});

describe('real 24 Nov 2026: the window of poly-ethusd, row by row', () => {
	const points = pointsOf(nov24 as RealDay);
	const data = buildTspLogData(
		NO_ROWS,
		createPrezoneIndex([]),
		{ from: '2026-11-24', to: '2026-11-24' },
		points,
	);
	// The poly-ethusd tSP window only; the same day's fx-ethusd iSP window is covered in tsp-log-isp.test.ts.
	const rows = (data.rows as readonly TspLogRow[]).filter((entry) => entry.windowKind === 'tSP');

	it('opens with #tSP-2 at 01:41 (a dash: Blue vGVA xPip 8.40 is no FrA) and closes with #dePrio at 02:08', () => {
		expect(rows[0]).toMatchObject({ hhmm: '01:41', statuses: ['#tSP-2'], pipsCentis: null });
		const closing = rows.filter((entry) => entry.statuses.includes('#dePrio'));
		expect(closing).toHaveLength(1);
		expect(closing[0]).toMatchObject({ hhmm: '02:08', action: 'cMCE', origin: 'sst' });
		// The three split rows of the same minute (FrA2-nMR AC, cMCE-Landing, regSVA) are rows of their own.
		expect(rows.filter((entry) => entry.hhmm === '02:08')).toHaveLength(4);
	});

	it('does not list the eGVA holders of the same day (amarket-ethusd 01:14, poly-btcusd 06:25)', () => {
		expect(rows.every((entry) => entry.chart === 'peth')).toBe(true);
		expect(
			rows.some((entry) => entry.statuses.some((status) => status.startsWith('eGVA'))),
		).toBe(false);
	});

	it('counts the Set Story split rows of 02:08 once per event (0.60 three times = 0.60)', () => {
		// FrA2-nMR AC, cMCE-Landing and regSVA each store 0.60 with the same aq_num at 02:08 (operator 2026-12-15,
		// "Satu kali per event"). D62: the 8.40 Blue vGVA xPip no longer counts, only the FrA records do:
		// FrA1-nMR AC -5.30 (02:00) + FrA2-nMR AC 0.60 (02:08, once) = -4.70 (was 3.70 with the 8.40).
		expect(dayTotalsOf(rows)[0]?.pipsCentis).toBe(-470);
		expect(
			rows.filter((entry) => entry.hhmm === '02:08').map((entry) => entry.pipsCentis),
		).toEqual([null, 60, null, null]);
	});
});

describe.skipIf(!hasFixtures)(
	'real 2 Sep 2026 with the pipeline rows of the contract fixtures',
	() => {
		const points = pointsOf(sep02 as RealDay);
		const pipeline = Object.fromEntries(
			CHART_IDS.map((chart) => [
				chart,
				pipelineRows(chart).map((entry, index) => ({
					id: `${chart}#${index}`,
					cells: { ...entry } as Record<string, string>,
				})),
			]),
		) as Record<ChartId, PipelineRow[]>;
		const range = { from: '2026-09-02', to: '2026-09-02' };

		it('the total does not change when real pipeline rows are present (pips are never counted twice)', () => {
			const withPipeline = buildTspLogData(pipeline, createPrezoneIndex([]), range, points);
			const sstOnly = buildTspLogData(NO_ROWS, createPrezoneIndex([]), range, points);
			expect(dayTotalsOf(withPipeline.rows)[0]?.pipsCentis).toBe(
				dayTotalsOf(sstOnly.rows)[0]?.pipsCentis,
			);
			expect(withPipeline.rows.every((entry) => entry.chart === 'peth')).toBe(true);
			expect(
				withPipeline.rows.filter((entry) => entry.origin === 'pipeline').length,
			).toBeGreaterThan(0);
			expect(withPipeline.outsideWindows).toBeGreaterThan(0);
		});
	},
);
