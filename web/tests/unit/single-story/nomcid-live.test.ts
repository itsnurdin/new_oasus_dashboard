import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupByMc } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { buildTspData } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import {
	dayView,
	NO_INDEX,
	rangeView,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * Data-level replay over the REAL live pipeline rows (Sept + Oct 2026, six charts, 61 trading days).
 * The files are large and not committed: set NOMCID_LIVE_DIR to the folder holding
 * `<chart>_V5_maincrypto.csv` (the rows the VM serves); without it this suite is skipped.
 * Pinned numbers are those of the rows live on the VM after the seam gap fill (OA-INC-18, 2026-12-07; before it:
 * 139 id-less rows, 127 adopted). `nomcid-excerpt.test.ts` pins the operator examples from a small committed excerpt.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const hasLive = DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`);

const ADOPTED_PER_CHART: Record<ChartId, number> = {
	peth: 16,
	pbtc: 25,
	fxeth: 15,
	fxbtc: 28,
	aeth: 15,
	abtc: 30,
};
const IDLESS_PER_CHART: Record<ChartId, number> = {
	peth: 18,
	pbtc: 27,
	fxeth: 17,
	fxbtc: 30,
	aeth: 17,
	abtc: 32,
};
const WHOLE = { from: '2026-09-01', to: '2026-10-31' };

describe.skipIf(!hasLive)('real live rows: adoption of the id-less rows (Sept + Oct 2026)', () => {
	const tables = (
		hasLive
			? Object.fromEntries(
					CHART_IDS.map((chart) => [
						chart,
						toPipelineRows(chart, readLiveRows(DIR, chart)),
					]),
				)
			: {}
	) as Record<ChartId, ReturnType<typeof toPipelineRows>>;
	const days = tradingDaysOfSeptOct();

	it('covers 61 trading days and finds 141 id-less rows (per chart as measured)', () => {
		expect(days).toHaveLength(61);
		for (const chart of CHART_IDS) {
			const idless = tables[chart].filter((row) => row.cells.MC_id === '').length;
			expect(idless, chart).toBe(IDLESS_PER_CHART[chart]);
		}
	});

	it('adopts 129 rows (per chart as measured) and leaves 12 in the fallback group', () => {
		let adopted = 0;
		let left = 0;
		for (const chart of CHART_IDS) {
			const view = wholeView(chart);
			const mine = view.filter((entry) => entry.adopted).length;
			expect(mine, chart).toBe(ADOPTED_PER_CHART[chart]);
			adopted += mine;
			left += view.filter((entry) => entry.groupId === '').length;
		}
		expect(adopted).toBe(129);
		expect(left).toBe(12);
	});

	const wholeView = (chart: ChartId, adopt = true) =>
		rangeView(chart, tables[chart], { from: '2026-08-01', to: '2026-12-31' }, adopt);

	it('keeps every row once in the whole range, unchanged: MR / ExitType multiset equal before and after', () => {
		for (const chart of CHART_IDS) {
			const before = wholeView(chart, false);
			const after = wholeView(chart, true);
			expect(after.length, chart).toBe(before.length);
			expect(after.length).toBe(tables[chart].length);
			expect(new Set(after.map((entry) => entry.row.id)).size).toBe(after.length);
			const multiset = (rows: typeof after) =>
				rows.map((entry) => `${entry.input.mr}|${entry.input.exitType}`).sort();
			expect(multiset(after)).toEqual(multiset(before));
			expect(after.map((entry) => entry.input)).toEqual(before.map((entry) => entry.input));
			expect(after.map((entry) => entry.row.id)).toEqual(before.map((entry) => entry.row.id));
		}
	});

	it('per trading day: nothing lost, nothing twice; the 10 adopted rows past 17:00 MOVE from their window day to the owner day of their MC as tail (D41)', () => {
		let moved = 0;
		let fallbackBefore = 0;
		let fallbackAfter = 0;
		for (const chart of CHART_IDS) {
			const listedAfter = new Map<string, number>();
			for (const day of days) {
				const before = dayView(chart, tables[chart], day, false);
				const after = dayView(chart, tables[chart], day, true);
				const beforeIds = new Set(before.map((entry) => entry.row.id));
				const afterIds = new Set(after.map((entry) => entry.row.id));
				expect(afterIds.size).toBe(after.length);
				for (const entry of after)
					listedAfter.set(entry.row.id, (listedAfter.get(entry.row.id) ?? 0) + 1);
				// a row of the day before adoption but not after it: an adopted row, now listed on its owner day
				for (const entry of before.filter((item) => !afterIds.has(item.row.id))) {
					expect(entry.kind, `${chart} ${day}`).toBe('');
					moved += 1;
				}
				for (const entry of after.filter((item) => !beforeIds.has(item.row.id))) {
					expect(entry.adopted && entry.kind === 'tail', `${chart} ${day}`).toBe(true);
				}
				const group = (rows: typeof before) =>
					groupByMc(rows).find((item) => item.mcId === '')?.rows.length ?? 0;
				fallbackBefore += group(before);
				fallbackAfter += group(after);
			}
			// D41: with adoption every physical row of the chart is listed on exactly one trading day
			expect(listedAfter.size, chart).toBe(tables[chart].length);
			expect(
				[...listedAfter.values()].every((count) => count === 1),
				chart,
			).toBe(true);
		}
		expect(moved).toBe(10);
		expect(fallbackAfter).toBeLessThan(fallbackBefore);
	});

	it('TSP Log output is unchanged: same pipeline row count and transaction rows as before the change', () => {
		let pipe = 0;
		let rows = 0;
		for (const day of days) {
			const data = buildTspData(tables, NO_INDEX, { from: day, to: day });
			pipe += data.pipelineRowCount;
			rows += data.rows.length;
		}
		// 22,989 / 22,763 before D41 counted the 2,113 carry listings a second time (hide-carry-live.test.ts).
		expect([pipe, rows]).toEqual([20876, 20650]);
		const all = buildTspData(tables, NO_INDEX, WHOLE);
		expect([all.pipelineRowCount, all.rows.length]).toEqual([20876, 20650]);
	}, 60_000);
});
