import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	carryPointersOf,
	groupByMc,
	splitCarry,
	verdictOf,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { buildTspData, tspKpis } from '@/app/(dashboard)/tsp-log/_lib/tsp-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { assignMcOwnership, rowsInRange } from '@/lib/mc-ownership';
import {
	dayRows,
	inputOf,
	NO_INDEX,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * D41 over the REAL live pipeline rows (Sept + Oct 2026, six charts, 61 trading days; set NOMCID_LIVE_DIR, skipped
 * without it). Every day view is built from the calendar span the pages load (`dayRows`), as the pages do. The old
 * listing is reproduced with the explicit option `carry: 'list'`.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const hasLive = DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`);
const WHOLE = { from: '2026-09-01', to: '2026-10-31' };

describe.skipIf(!hasLive)(
	'real live rows: carry rows are listed on their owner day only (D41)',
	() => {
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
		const view = (chart: ChartId, day: string, carry: 'hide' | 'list') =>
			buildPipelineView(
				chart,
				dayRows(tables[chart], day),
				inputOf,
				NO_INDEX,
				{ from: day, to: day },
				{ carry },
			);

		it('Single Story: 2,225 carry listings before, none now; each of the rows of a chart is listed on exactly one day', () => {
			let carry = 0;
			let cardsBefore = 0;
			let cardsAfter = 0;
			for (const chart of CHART_IDS) {
				const seen = new Map<string, number>();
				for (const day of days) {
					const before = view(chart, day, 'list');
					const after = view(chart, day, 'hide');
					carry += before.filter((entry) => entry.kind === 'carry').length;
					expect(after.filter((entry) => entry.kind === 'carry')).toHaveLength(0);
					// hiding removes exactly the carry listings, nothing else changes
					expect(after.map((entry) => entry.row.id)).toEqual(
						before
							.filter((entry) => entry.kind !== 'carry')
							.map((entry) => entry.row.id),
					);
					cardsBefore += groupByMc(before).length;
					cardsAfter += groupByMc(after).length;
					for (const entry of after)
						seen.set(entry.row.id, (seen.get(entry.row.id) ?? 0) + 1);
				}
				expect(seen.size, chart).toBe(tables[chart].length);
				expect(
					[...seen.values()].every((count) => count === 1),
					chart,
				).toBe(true);
			}
			// D45: 2,056 + the 169 rows of the 6 MCs whose TpPdL lies before 17:00 (listed on the TpPdL day, carry on the next).
			expect(carry).toBe(2225);
			// the 120 cards that held only carry rows, + the 6 D45 MCs on their first-row day (all their rows are carry there)
			expect(cardsBefore - cardsAfter).toBe(126);
		});

		it('TSP Log: whole range identical (20,876 / 20,650); per-day sums 23,158 / 22,932 -> 20,876 / 20,650 = the 2,282 carry listings, now on their owner day', () => {
			const sums = (carry: 'hide' | 'list') => {
				let pipe = 0;
				let rows = 0;
				let carried = 0;
				for (const day of days) {
					const data = buildTspData(tables, NO_INDEX, { from: day, to: day }, { carry });
					pipe += data.pipelineRowCount;
					rows += data.rows.length;
					carried += data.rows.filter((row) => row.kind === 'carry').length;
				}
				return { pipe, rows, carried };
			};
			const before = sums('list');
			const after = sums('hide');
			// D45: 22,989 / 22,763 before D45 + the 169 rows of the 6 MCs that now start at their TpPdL (carry on the next day).
			expect([before.pipe, before.rows]).toEqual([23158, 22932]);
			expect([after.pipe, after.rows, after.carried]).toEqual([20876, 20650, 0]);
			expect(before.pipe - after.pipe).toBe(2282);
			expect(before.rows - after.rows).toBe(before.carried);
			for (const carry of ['hide', 'list'] as const) {
				const whole = buildTspData(tables, NO_INDEX, WHOLE, { carry });
				expect([whole.pipelineRowCount, whole.rows.length], carry).toEqual([20876, 20650]);
			}
			const hidden = buildTspData(tables, NO_INDEX, WHOLE);
			const listed = buildTspData(tables, NO_INDEX, WHOLE, { carry: 'list' });
			expect(hidden.rows.map((row) => [row.id, row.kind, row.mcId])).toEqual(
				listed.rows.map((row) => [row.id, row.kind, row.mcId]),
			);
			expect(tspKpis(hidden, hidden.rows, false)).toEqual(
				tspKpis(listed, listed.rows, false),
			);
		}, 120_000);

		it('TSP Log: every transaction row is listed on exactly one day (a pair that straddles 17:00 stays on one day)', () => {
			const seen = new Map<string, number>();
			for (const day of days)
				for (const row of buildTspData(tables, NO_INDEX, { from: day, to: day }).rows)
					seen.set(row.id, (seen.get(row.id) ?? 0) + 1);
			expect(seen.size).toBe(20650);
			expect([...seen.values()].every((count) => count === 1)).toBe(true);
		}, 60_000);

		it('long MCs (D41 amendment): every row is listed on at least one day page; the rows that need the fallback day are counted', () => {
			let fallback = 0;
			const mcs = new Set<string>();
			for (const chart of CHART_IDS) {
				const seen = new Set<string>();
				for (const day of days) {
					const page = dayRows(tables[chart], day);
					const owned = assignMcOwnership(page, (row) => {
						const input = inputOf(row);
						return {
							time: input.time,
							mcId: input.mcId,
							mr: input.mr,
							exitType: input.exitType,
							tpPdLtime: input.tpPdLtime,
						};
					});
					for (const entry of rowsInRange(owned, { from: day, to: day }))
						seen.add(entry.owned.row.id);
					for (const entry of owned)
						if (entry.fallbackDay !== null && entry.windowDay === day) {
							fallback += 1;
							mcs.add(`${chart}:${entry.mcId}`);
						}
				}
				expect(seen.size, chart).toBe(tables[chart].length);
			}
			// measured: no live MC outlives the span of its start day without a page that lists its rows
			expect([fallback, mcs.size]).toEqual([0, 0]);
		});

		it('pointer line (D41 R3): the chart-days that hold rows of the previous day MC say so; the empty ones are the six', () => {
			const empty: string[] = [];
			let withPointer = 0;
			let cutsCleanly = 0;
			let hiddenRows = 0;
			for (const chart of CHART_IDS)
				for (const day of days) {
					const { shown, hidden } = splitCarry(view(chart, day, 'list'));
					const pointers = carryPointersOf(hidden);
					const verdict = verdictOf(chart, groupByMc(shown), pointers.length);
					if (pointers.length > 0) withPointer += 1;
					hiddenRows += hidden.length;
					// "cuts cleanly" is never said while rows of an earlier MC fall in the window
					if (verdict.text.includes('cuts cleanly')) {
						cutsCleanly += 1;
						expect(pointers).toHaveLength(0);
					}
					expect(pointers.reduce((sum, pointer) => sum + pointer.count, 0)).toBe(
						hidden.length,
					);
					if (shown.length === 0 && hidden.length > 0) empty.push(`${chart} ${day}`);
				}
			// D45 (measured): 2,056 / 120 / 168 before; the 6 TpPdL MCs add their 169 rows as hidden carry on the first-row
			// day, 5 more chart-days get a pointer line and 6 fewer chart-days read 'cuts cleanly'.
			expect(hiddenRows).toBe(2225);
			expect(withPointer).toBe(125);
			expect(cutsCleanly).toBe(162);
			expect(empty).toEqual([
				'pbtc 2026-09-18',
				'pbtc 2026-10-15',
				'fxeth 2026-10-08',
				'fxbtc 2026-09-17',
				'abtc 2026-09-17',
				'abtc 2026-10-26',
			]);
		});

		it('Chart page option: carry list on one day gives the carry rows back (the consumer that keeps them)', () => {
			const day = buildTspData(
				tables,
				NO_INDEX,
				{ from: '2026-10-17', to: '2026-10-17' },
				{ carry: 'list' },
			);
			expect(day.rows.filter((row) => row.kind === 'carry').length).toBeGreaterThan(0);
		});

		it('fxeth: 15-16 Oct = 98 rows, 16-17 Oct = 6 rows from 11:37, 15-17 Oct = 104 rows', () => {
			const first = view('fxeth', '2026-10-16', 'hide');
			const second = view('fxeth', '2026-10-17', 'hide');
			expect([first.length, second.length]).toEqual([98, 6]);
			expect(second[0]?.input.time).toBe('2026-10-17 11:37:00');
			expect(view('fxeth', '2026-10-17', 'list')).toHaveLength(23);
			const both = buildPipelineView('fxeth', tables.fxeth, inputOf, NO_INDEX, {
				from: '2026-10-16',
				to: '2026-10-17',
			});
			expect(both).toHaveLength(104);
		});
	},
);
