import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	buildPipelineView,
	carryPointersOf,
	splitCarry,
} from '@/app/(dashboard)/single-story/_lib/pipeline-view';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { addTradingDays } from '@/lib/trading-day';
import { calendarSpanOf } from '@/lib/trading-range';
import {
	type ChartRow,
	checkAllPartitions,
	partitionOf,
	singleDayLister,
} from '../lib/range-partition';
import {
	inputOf,
	NO_INDEX,
	readLiveRows,
	toPipelineRows,
	tradingDaysOfSeptOct,
} from './nomcid-helpers';

/**
 * D41 amendment 2 over the REAL live pipeline rows (Sept + Oct 2026, six charts, 61 trading days; set NOMCID_LIVE_DIR,
 * skipped without it). The user walks the pages with Prev / Next (ranges of k days) or 'Full Month', so every partition
 * of the 61 days into consecutive ranges of k days, at every offset, is built from the calendar span a page loads and
 * checked: every physical row is listed on at least one view, never twice in one view, and a hidden row's pointer
 * ('listed under <owner day>') leads to a single-day page that lists it.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const hasLive = DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`);
const FIRST = '2026-09-01';
const LAST = '2026-10-31';
/** k = 1 .. 14, 21 and 31 (a calendar month); the full 1 .. 31 sweep is the same code with more lengths. */
const LENGTHS = [...Array.from({ length: 14 }, (_, index) => index + 1), 21, 31];

describe.skipIf(!hasLive)(
	'real live rows: every partition into ranges of k days (D41 amendment 2)',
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
		const chartRows = (chart: ChartId): ChartRow[] =>
			tables[chart].map((row) => ({ id: row.id, input: inputOf(row) }));

		for (const chart of CHART_IDS)
			it(`${chart}: no row is lost, none is listed twice in one view, every pointer is true (k = ${LENGTHS.join(', ')}, every offset)`, () => {
				const { failures } = checkAllPartitions(chartRows(chart), FIRST, LAST, LENGTHS);
				expect(failures).toEqual([]);
			}, 120_000);

		it('rows listed on two views of one partition (accepted): none for k = 1; only the rows of an MC that outlives the span of its start day for k >= 2', () => {
			const worst: Record<string, number> = {};
			for (const chart of CHART_IDS) {
				const { onSeveralViews } = checkAllPartitions(
					chartRows(chart),
					FIRST,
					LAST,
					LENGTHS,
				);
				expect(onSeveralViews.get(1), chart).toBe(0);
				worst[chart] = Math.max(...onSeveralViews.values());
			}
			// pbtc c69d7b96 (6 rows after a data hole), fxeth ca2d34dc (27) and fxbtc dc048ef6 (40): the two weekend MCs
			expect(worst).toEqual({ peth: 0, pbtc: 6, fxeth: 27, fxbtc: 40, aeth: 0, abtc: 0 });
		}, 120_000);

		it('the pointer line of the page code (carryPointersOf) is true for every hidden row of a range view: the single-day page of the owner day lists it', () => {
			const days = tradingDaysOfSeptOct();
			for (const chart of CHART_IDS) {
				const singleDay = singleDayLister(chartRows(chart));
				for (const length of [2, 3, 7]) {
					for (let offset = 0; offset < length; offset++) {
						for (const range of partitionOf(
							days[0] as string,
							days[days.length - 1] as string,
							length,
							offset,
						)) {
							const span = calendarSpanOf(range);
							const rows = tables[chart].filter((row) => {
								const date = (row.cells.time ?? '').slice(0, 10);
								return date >= span.from && date <= span.to;
							});
							const listed = buildPipelineView(
								chart,
								rows,
								inputOf,
								NO_INDEX,
								{ from: range.start, to: range.end },
								{ carry: 'list' },
							);
							const { hidden } = splitCarry(listed);
							for (const pointer of carryPointersOf(hidden)) {
								const lists = singleDay(pointer.ownerDay);
								const mine = hidden.filter(
									(entry) => entry.groupId === pointer.mcId,
								);
								expect(
									mine
										.filter((entry) => !lists.has(entry.row.id))
										.map((entry) => entry.input.time),
									`${chart} ${range.start}..${range.end} MC ${pointer.mcId}`,
								).toEqual([]);
							}
						}
					}
				}
			}
		}, 120_000);

		it('mayHide clause (a), live background (review P1): a dense MC injected into every live chart has no false pointer and loses no row', () => {
			// The real rows of the chart are the background (several MCs interleave). One synthetic MC `zzinj` is added: it
			// starts 22:01, runs 22 h to the next day's 20:06 and 22 h more to 18:11 (own rows at most 23 h apart), the
			// shape of the review P1 chart. Without clause (a) of `mayHide` about 90% of the starts below lose their pointer.
			const days = tradingDaysOfSeptOct();
			const failures: string[] = [];
			for (const chart of CHART_IDS) {
				const rows = chartRows(chart);
				for (let at = 1; at < days.length - 4; at += 3) {
					const day = days[at] as string;
					const injected: ChartRow[] = [
						[day, '22:01:00'],
						[addTradingDays(day, 1), '20:06:00'],
						[addTradingDays(day, 2), '18:11:00'],
					].map(([date, time], index) => ({
						id: `zzinj${index}`,
						input: {
							time: `${date} ${time}`,
							mcId: 'zzinj',
							mr: index === 2 ? 'MCEND' : '1',
						},
					}));
					const all = [...rows, ...injected].sort((a, b) =>
						a.input.time < b.input.time ? -1 : a.input.time > b.input.time ? 1 : 0,
					);
					for (const problem of checkAllPartitions(all, FIRST, LAST, [2, 3], 2).failures)
						if (problem.includes('zzinj')) failures.push(`${chart} ${day} ${problem}`);
				}
			}
			expect(failures).toEqual([]);
		}, 240_000);

		describe('the two live MCs that span a weekend', () => {
			const view = (chart: ChartId, from: string, to: string) => {
				const span = calendarSpanOf({ start: from, end: to });
				const rows = tables[chart].filter((row) => {
					const date = (row.cells.time ?? '').slice(0, 10);
					return date >= span.from && date <= span.to;
				});
				const listed = buildPipelineView(
					chart,
					rows,
					inputOf,
					NO_INDEX,
					{ from, to },
					{ carry: 'list' },
				);
				return { ...splitCarry(listed), all: listed };
			};
			const of = (mcId: string, entries: ReturnType<typeof view>['shown']) =>
				entries.filter((entry) => entry.groupId === mcId);

			it('fxeth ca2d34dc (42 rows, 2 Oct 15:15 .. 4 Oct 21:14): single days and the owner range are unchanged', () => {
				expect(
					of('ca2d34dc', view('fxeth', '2026-10-02', '2026-10-02').shown),
				).toHaveLength(15);
				expect(
					of('ca2d34dc', view('fxeth', '2026-10-05', '2026-10-05').shown),
				).toHaveLength(27);
				expect(
					of('ca2d34dc', view('fxeth', '2026-10-02', '2026-10-09').shown),
				).toHaveLength(42);
			});

			it('fxeth 3 Oct .. 9 Oct lists the 27 rows from 4 Oct 17:01 (as tail), hides nothing, and has no pointer for them', () => {
				for (const [from, to] of [
					['2026-10-03', '2026-10-09'],
					['2026-10-04', '2026-10-05'],
				] as const) {
					const { shown, hidden } = view('fxeth', from, to);
					expect(of('ca2d34dc', shown), `${from}..${to}`).toHaveLength(27);
					expect(of('ca2d34dc', shown)[0]?.input.time, `${from}..${to}`).toBe(
						'2026-10-04 17:01:00',
					);
					expect(
						carryPointersOf(hidden).filter((pointer) => pointer.mcId === 'ca2d34dc'),
						`${from}..${to}`,
					).toEqual([]);
				}
			});

			it('fxbtc dc048ef6 (48 rows, 9 Oct 14:58 .. 11 Oct 22:33): the 40 rows from 11 Oct 17:14 are listed on 10 Oct .. 16 Oct, no pointer', () => {
				expect(
					of('dc048ef6', view('fxbtc', '2026-10-09', '2026-10-09').shown),
				).toHaveLength(8);
				expect(
					of('dc048ef6', view('fxbtc', '2026-10-12', '2026-10-12').shown),
				).toHaveLength(40);
				expect(
					of('dc048ef6', view('fxbtc', '2026-10-08', '2026-10-15').shown),
				).toHaveLength(48);
				for (const [from, to] of [
					['2026-10-10', '2026-10-16'],
					['2026-10-11', '2026-10-12'],
				] as const) {
					const { shown, hidden } = view('fxbtc', from, to);
					expect(of('dc048ef6', shown), `${from}..${to}`).toHaveLength(40);
					expect(of('dc048ef6', shown)[0]?.input.time, `${from}..${to}`).toBe(
						'2026-10-11 17:14:00',
					);
					expect(
						carryPointersOf(hidden).filter((pointer) => pointer.mcId === 'dc048ef6'),
					).toEqual([]);
				}
			});
		});
	},
);
