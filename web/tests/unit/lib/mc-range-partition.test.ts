import { describe, expect, it } from 'vitest';
import { addTradingDays } from '@/lib/trading-day';
import {
	type ChartRow,
	chartWith,
	chartWithBackground,
	checkAllPartitions,
	clockAt,
	viewOf,
} from './range-partition';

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

describe('mayHide clause (a): the MC start date is later than the first calendar date the view loads (review P1)', () => {
	// m1 starts 20 Sep 22:01; b3 is another MC. The range 23..24 Sep loads from 21 Sep: it reads m1 21 Sep 20:06 as the
	// first MC row and b3 (21 Sep 04:40) proves "a row came before", so without clause (a) the 22 Sep 18:11 row is hidden
	// with a pointer to 22 Sep, whose single-day page (it loads from 20 Sep and sees the true start) does not list it.
	const rows: ChartRow[] = [
		['2026-09-20 22:01:00', 'm1'],
		['2026-09-21 04:40:00', 'b3'],
		['2026-09-21 20:06:00', 'm1'],
		['2026-09-22 18:11:00', 'm1'],
	].map(([time, mcId], index) => ({ id: `r${index}`, input: { time, mcId, mr: '1' } }));

	it('lists the 22 Sep 18:11 row on the range 23..24 Sep (tail) instead of hiding it', () => {
		const listed = viewOf(rows, { start: '2026-09-23', end: '2026-09-24' });
		expect(listed.map((entry) => [entry.owned.row.id, entry.kind])).toContainEqual([
			'r3',
			'tail',
		]);
	});

	it('every partition into ranges of 2 and 3 days has no false pointer and loses no row', () => {
		expect(checkAllPartitions(rows, '2026-09-18', '2026-09-30', [2, 3], 2).failures).toEqual(
			[],
		);
	});

	it('dense random charts (own rows at most 23 h apart, interleaved MCs, same-minute rows): no false pointer, no lost row', () => {
		let seed = 20261211;
		const next = () => {
			seed = (seed * 1664525 + 1013904223) % 4294967296;
			return seed / 4294967296;
		};
		const problems: string[] = [];
		for (let round = 0; round < 150; round++) {
			const mcs = 2 + Math.floor(next() * 4);
			const rows: ChartRow[] = [];
			const clock = new Array<number>(mcs).fill(0).map(() => Math.floor(next() * 6 * 60));
			const rowsPerMc = 4 + Math.floor(next() * 8);
			for (let step = 0; step < rowsPerMc; step++)
				for (let mc = 0; mc < mcs; mc++) {
					clock[mc] += 1 + Math.floor(next() * 23 * 60);
					rows.push({
						id: `r${rows.length}`,
						input: {
							time: clockAt('2026-09-12', clock[mc]),
							mcId: `mc${mc}`,
							mr: step === rowsPerMc - 1 ? 'MCEND' : '1',
						},
					});
				}
			for (const problem of checkAllPartitions(
				rows,
				'2026-09-10',
				addTradingDays('2026-09-12', 20),
				[2, 3, 5, 7],
				2,
			).failures)
				problems.push(`round ${round} ${problem}`);
		}
		expect(problems).toEqual([]);
	}, 120_000);
});

describe('D45: an MC whose TpPdLtime lies before its first row (owner day = TpPdL trading day)', () => {
	/** Every second row of MC `m` carries the TpPdLtime `lead` minutes before its first row (the others are blank, as entry / exit rows). */
	const withTpPdL = (rows: readonly ChartRow[], lead: number): ChartRow[] => {
		const first = rows.find((row) => row.input.mcId === 'm')?.input.time ?? '';
		const tp = clockAt(
			first.slice(0, 10),
			Number(first.slice(11, 13)) * 60 + Number(first.slice(14, 16)) - lead,
		);
		let seen = 0;
		return rows.map((row) =>
			row.input.mcId === 'm'
				? { ...row, input: { ...row.input, tpPdLtime: seen++ % 2 === 0 ? tp : '' } }
				: row,
		);
	};

	for (const lead of [20, 130, 600])
		for (const days of [1, 2, 3, 5])
			for (const stepHours of [1, 5, 12])
				it(`TpPdL ${lead} min before the first row, MC of ${days} day(s), a row every ${stepHours} h, any start hour`, () => {
					const problems: string[] = [];
					for (let hour = 0; hour < 24; hour += 3) {
						const rows = withTpPdL(
							chartWithBackground(START, hour, days, stepHours),
							lead,
						);
						for (const problem of checkAllPartitions(rows, FIRST, LAST, LENGTHS, 2)
							.failures)
							problems.push(`h${hour} ${problem}`);
					}
					expect(problems).toEqual([]);
				});

	it('the TpPdL day is the owner: a 17:12 first row with TpPdL 16:47 is listed on the earlier single day only', () => {
		const rows = withTpPdL(chartWithBackground('2026-09-10', 17, 1, 1), 25);
		const m = (start: string) =>
			viewOf(rows, { start, end: start }).filter((entry) => entry.owned.mcId === 'm');
		expect(m('2026-09-10').length).toBeGreaterThan(0);
		expect(m('2026-09-10').every((entry) => entry.kind === 'tail')).toBe(true);
		expect(m('2026-09-11')).toEqual([]);
	});

	/**
	 * Council C1 (2026-12-11): the TpPdLtime a page reads must not depend on which later rows it loaded. A page takes it
	 * only from the rows on the calendar date of the MC's first loaded row, so every page and every simulation that
	 * loads that first row sees the same value. Here the first row carrying it (10 Oct) is two dates after the MC's
	 * first row (8 Oct 18:00), so it is ignored: the MC starts at its first row and no row is lost.
	 */
	describe('C1: the first row that carries the TpPdLtime is on a later date than the first row of the MC', () => {
		const chart = (tpOnThird: string): ChartRow[] => [
			{ id: 'bg1', input: { time: '2026-10-05 10:00:00', mcId: 'a', mr: '1' } },
			{ id: 'bg2', input: { time: '2026-10-07 10:00:00', mcId: 'a', mr: 'MCEND' } },
			{ id: 'bg3', input: { time: '2026-10-08 09:00:00', mcId: 'b', mr: 'MCEND' } },
			{ id: 'm1', input: { time: '2026-10-08 18:00:00', mcId: 'm', mr: '1' } },
			{ id: 'r', input: { time: '2026-10-09 10:00:00', mcId: 'm', mr: '1' } },
			{
				id: 'm3',
				input: { time: '2026-10-10 10:00:00', mcId: 'm', mr: '1', tpPdLtime: tpOnThird },
			},
			{ id: 'm4', input: { time: '2026-10-11 10:00:00', mcId: 'm', mr: 'MCEND' } },
			{ id: 'bg4', input: { time: '2026-10-12 10:00:00', mcId: 'c', mr: 'MCEND' } },
		];
		const lost = (rows: ChartRow[]) =>
			checkAllPartitions(rows, '2026-10-04', '2026-10-14', [1, 2, 3]).failures.filter(
				(problem) => problem.includes('lost'),
			);

		it('no row is lost on any partition (k = 1, 2, 3)', () => {
			expect(lost(chart('2026-10-08 16:00:00'))).toEqual([]);
		});

		it('the failures equal those of the same rows without the TpPdLtime cell', () => {
			expect(
				checkAllPartitions(
					chart('2026-10-08 16:00:00'),
					'2026-10-04',
					'2026-10-14',
					[1, 2, 3],
				).failures,
			).toEqual(
				checkAllPartitions(chart(''), '2026-10-04', '2026-10-14', [1, 2, 3]).failures,
			);
		});
	});

	/**
	 * F1 (kills mutant M12, `ownerSpanEnd` from the first row): the fx weekend shape. TpPdL Friday 16:xx, first row
	 * Friday 17:01, no row on Saturday, none on Sunday before 17:00. The span a single-day page loads ends
	 * SPAN_DAYS_AFTER trading days after the TpPdL day, so a row that `inOwnerSpan` reads from the first-row day is
	 * wrongly in span, a range hides it, and the walk loses it (live shape: fxeth `ca2d34dc`, fxbtc `dc048ef6`).
	 */
	describe('F1: fx weekend, TpPdL Friday 16:xx, first row Friday 17:01, no Saturday rows', () => {
		const FRIDAY = '2026-09-11';
		const weekend = (days: number, stepHours: number, lead: number): ChartRow[] => {
			const rows = chartWithBackground(FRIDAY, 17, days, stepHours).filter((row) => {
				const date = row.input.time.slice(0, 10);
				if (date === '2026-09-12') return false;
				return !(date === '2026-09-13' && row.input.time.slice(11) < '17:00:00');
			});
			const first = rows.find((row) => row.input.mcId === 'm')?.input.time ?? '';
			const tp = clockAt(first.slice(0, 10), 17 * 60 + 1 - lead);
			return rows.map((row) =>
				row.input.mcId === 'm' ? { ...row, input: { ...row.input, tpPdLtime: tp } } : row,
			);
		};

		for (const lead of [5, 25, 131])
			for (const days of [2, 3, 4])
				for (const stepHours of [1, 5])
					it(`TpPdL ${lead} min before 17:01, MC of ${days} day(s), a row every ${stepHours} h: no row is lost or listed twice`, () => {
						const rows = weekend(days, stepHours, lead);
						const first = rows.find((row) => row.input.mcId === 'm')?.input.time ?? '';
						expect(first).toBe(`${FRIDAY} 17:01:00`);
						expect(rows.some((row) => row.input.time.startsWith('2026-09-12'))).toBe(
							false,
						);
						expect(
							checkAllPartitions(
								rows,
								'2026-09-05',
								'2026-09-25',
								[1, 2, 3, 4, 5, 6, 7, 14],
								1,
							).failures,
						).toEqual([]);
					});
	});
});
