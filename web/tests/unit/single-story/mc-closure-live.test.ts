import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupByMc } from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { buildTspData } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { mcEndText } from '@/lib/mc-closure';
import {
	dayView,
	NO_INDEX,
	rangeView,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * Data-level replay of rule S (D36) over the REAL live pipeline rows (Sept + Oct 2026, six charts, 61
 * trading days). The files are large and not committed: set MCCLOSURE_LIVE_DIR (or NOMCID_LIVE_DIR) to
 * the folder holding `<chart>_V5_maincrypto.csv` (the rows the VM serves); without it this suite is
 * skipped. `mc-closure-excerpt.test.ts` pins the three cases from a small committed excerpt.
 */
const DIR = process.env.MCCLOSURE_LIVE_DIR ?? process.env.NOMCID_LIVE_DIR ?? '';
const hasLive = DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`);

/** The three mid-file MCs that never got an MCEND row, and what replaces them. */
const CLOSED: Record<string, string | null> = {
	'fxeth|3d82ee22': 'closed without MCEND, last row 2026-09-28 06:29 ET, replaced by 189bf33e',
	'aeth|637f8ad6': 'closed without MCEND, last row 2026-10-30 18:46 ET, replaced by ca645737',
	'abtc|1c0ae6a6': 'closed without MCEND, last row 2026-10-15 12:16 ET',
};
/** The two real month-end cuts: no later MC exists, they keep "still running". */
const MONTH_END = ['aeth|7fdf23c8', 'fxeth|f5d2f0c3'];
const WIDE = { from: '2026-08-01', to: '2026-12-31' };

const strip = <T extends { mcClosure: unknown }>(entries: readonly T[]) =>
	entries.map(({ mcClosure: _closure, ...rest }) => rest);
const plain = (groups: ReturnType<typeof groupByMc>) =>
	groups.map(({ closure: _closure, rows, ...rest }) => ({
		...rest,
		rows: rows.map((row) => row.index),
	}));

describe.skipIf(!hasLive)('real live rows: rule S, closed without MCEND (Sept + Oct 2026)', () => {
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

	const closedKeys = (chart: ChartId, view: ReturnType<typeof rangeView>) =>
		groupByMc(view)
			.filter((group) => group.closure !== null)
			.map((group) => `${chart}|${group.mcId}`);

	it('whole range: exactly the 3 MCs are closed, with the pinned text; the 2 month-end MCs run on', () => {
		const closed: string[] = [];
		const running: string[] = [];
		for (const chart of CHART_IDS) {
			const groups = groupByMc(rangeView(chart, tables[chart], WIDE));
			for (const group of groups) {
				const key = `${chart}|${group.mcId}`;
				if (group.closure !== null) {
					closed.push(key);
					expect(mcEndText(group.end, group.closure), key).toBe(CLOSED[key]);
				} else if (group.mcId !== '' && group.end === null) running.push(key);
			}
		}
		expect(closed.sort()).toEqual(Object.keys(CLOSED).sort());
		expect(running.sort()).toEqual([...MONTH_END].sort());
	});

	it('every trading day of every chart: only those 3 MCs ever show the closed label', () => {
		const seen = new Set<string>();
		for (const chart of CHART_IDS)
			for (const day of days)
				for (const key of closedKeys(chart, dayView(chart, tables[chart], day)))
					seen.add(key);
		expect([...seen].sort()).toEqual(Object.keys(CLOSED).sort());
	});

	it('all other cards, counts, carry, tail, grey, adopted and ordinals equal rule S off (6 charts, 61 days + whole range: 1600 cards, 1720 before D41)', () => {
		let cards = 0;
		for (const chart of CHART_IDS) {
			for (const day of [...days, undefined]) {
				const on = day
					? dayView(chart, tables[chart], day)
					: rangeView(chart, tables[chart], WIDE);
				const off = day
					? dayView(chart, tables[chart], day, true, false)
					: rangeView(chart, tables[chart], WIDE, true, false);
				expect(strip(on), `${chart} ${day}`).toEqual(strip(off));
				const groupsOn = groupByMc(on);
				expect(plain(groupsOn), `${chart} ${day}`).toEqual(plain(groupByMc(off)));
				expect(groupByMc(off).every((group) => group.closure === null)).toBe(true);
				// the label changed only on a card that is running, has no end, and names one of the 3
				for (const group of groupsOn) {
					const key = `${chart}|${group.mcId}`;
					expect(group.closure === null || group.end === null, key).toBe(true);
					cards += 1;
				}
			}
		}
		// D41: 120 cards held only carry rows (an MC listed on a later day with nothing but its carried rows) and are gone.
		expect(cards).toBe(1600);
	});

	it('TSP Log output is unchanged: same pipeline row count and transaction rows as before D36', () => {
		let pipe = 0;
		let rows = 0;
		for (const day of days) {
			const data = buildTspData(tables, NO_INDEX, { from: day, to: day });
			pipe += data.pipelineRowCount;
			rows += data.rows.length;
		}
		// 22,989 / 22,763 before D41 counted the 2,113 carry listings a second time; see hide-carry-live.test.ts.
		expect([pipe, rows]).toEqual([20876, 20650]);
	}, 60_000);
});
