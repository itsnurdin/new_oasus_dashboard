import { describe, expect, it } from 'vitest';
import { addTradingDays } from '@/lib/trading-day';
import { type ChartRow, chartWith, checkAllPartitions, clockAt } from './range-partition';

/**
 * D41 amendment 2: a page loads only `calendarSpanOf` of its range and reads the MC start from its own first loaded
 * row, so the rule 'a row of an MC that started before the range is hidden' must hold for a RANGE of any length, not
 * only for a single day. The user walks the pages with Prev / Next (ranges of k days) or 'Full Month'; the simulation
 * lists every range of every partition of the days into k consecutive days at every offset, exactly as the app does
 * (`range-partition.ts`), and checks: every physical row is listed on at least one view of the partition, never twice
 * within one view, and (ranges of 2+ days) a hidden row's pointer ('listed under <owner day>') leads to a single-day
 * page that lists it. A SINGLE-day page of an MC that outlives the span of its start day by more than
 * SPAN_DAYS_AFTER days still names the start day while the row is listed on its fallback day (D41 amendment 1, not
 * changed here; no live MC reaches it, the live test checks pointers for every k).
 */
const START = '2026-09-10';
const FIRST = addTradingDays(START, -3);
const LAST = addTradingDays(START, 16);
const LENGTHS = [1, 2, 3, 4, 5, 6, 7, 10, 14];

describe('synthetic MCs of 1..10 calendar days: every partition into ranges of k days at every offset', () => {
	for (const days of [1, 2, 3, 4, 5, 6, 8, 10])
		for (const stepHours of [1, 5, 12, 30, 50])
			it(`MC of ${days} day(s), a row every ${stepHours} h, any start hour`, () => {
				const problems: string[] = [];
				for (let hour = 0; hour < 24; hour += 3) {
					const rows = chartWith(START, hour, days, stepHours);
					for (const problem of checkAllPartitions(rows, FIRST, LAST, LENGTHS, 2)
						.failures)
						problems.push(`h${hour} ${problem}`);
				}
				expect(problems).toEqual([]);
			});
});

describe('seeded random charts: sparse gaps, weekends, several MCs per chart', () => {
	it('every partition lists every row on at least one view, never twice in one view, true pointers', () => {
		let seed = 20261210;
		const next = () => {
			seed = (seed * 1664525 + 1013904223) % 4294967296;
			return seed / 4294967296;
		};
		const problems: string[] = [];
		for (let round = 0; round < 40; round++) {
			const rows: ChartRow[] = [];
			let minutes = 0;
			for (let mc = 0; mc < 4; mc++) {
				const count = 1 + Math.floor(next() * 12);
				for (let at = 0; at < count; at++) {
					minutes += Math.floor(next() * 70 * 60);
					const last = at === count - 1;
					rows.push({
						id: `r${rows.length}`,
						input: {
							time: clockAt('2026-09-08', minutes),
							mcId: `mc${mc}`,
							mr: last && next() < 0.7 ? 'MCEND' : '1',
						},
					});
				}
				minutes += Math.floor(next() * 12 * 60);
			}
			const first = addTradingDays('2026-09-08', -3);
			const last = addTradingDays(
				rows[rows.length - 1]?.input.time.slice(0, 10) as string,
				4,
			);
			for (const problem of checkAllPartitions(rows, first, last, LENGTHS, 2).failures)
				problems.push(`round ${round} ${problem}`);
		}
		expect(problems).toEqual([]);
	});
});
