import { describe, expect, it } from 'vitest';
import { assignMcOwnership, type McRowInput, rowsInRange } from '@/lib/mc-ownership';
import { addTradingDays } from '@/lib/trading-day';
import { calendarSpanOf, daysInRange } from '@/lib/trading-range';

/**
 * D41 amendment 1, SINGLE-day pages: "a row never disappears, it moves to its owner day" holds for an MC of 1..10
 * calendar days (tested lengths and gaps below, not proven for any length). Every page loads only the calendar span of
 * its range (`calendarSpanOf`), so the owner-day page cannot list a row that lies beyond its span. The simulation loads
 * each page exactly as the app does and checks every physical row. Ranges of 2 and 3 days are only checked for 'never
 * twice' here; RANGE views (Prev / Next, Full Month) are covered by `mc-range-partition.test.ts` (D41 amendment 2).
 */
interface SimRow extends McRowInput {
	readonly id: string;
}
const read = (row: SimRow): McRowInput => row;
const pad = (value: number) => String(value).padStart(2, '0');

/** Clock text of the start date + an offset in minutes (UTC container only, no clock is converted). */
function clockAt(startDate: string, minutes: number): string {
	const date = new Date(Date.parse(`${startDate}T00:00:00Z`) + minutes * 60_000);
	return `${date.toISOString().slice(0, 10)} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:00`;
}

/** One chart: an MC `m` of `days` calendar days (row every `stepHours`, last row MCEND) between two short MCs. */
function chartWith(
	startDate: string,
	startHour: number,
	days: number,
	stepHours: number,
): SimRow[] {
	const rows: SimRow[] = [];
	const push = (time: string, mcId: string, mr = '1') =>
		rows.push({ id: `r${rows.length}`, time, mcId, mr });
	push(clockAt(startDate, -600), 'before');
	push(clockAt(startDate, -590), 'before', 'MCEND');
	const total = days * 24 * 60;
	for (let at = startHour * 60; at < startHour * 60 + total; at += stepHours * 60)
		push(clockAt(startDate, at), 'm');
	push(clockAt(startDate, startHour * 60 + total), 'm', 'MCEND');
	push(clockAt(startDate, startHour * 60 + total + 30), 'after');
	return rows;
}

function pageOf(rows: readonly SimRow[], range: { start: string; end: string }): SimRow[] {
	const span = calendarSpanOf(range);
	return rows.filter((row) => {
		const date = row.time.slice(0, 10);
		return date >= span.from && date <= span.to;
	});
}

function listed(rows: readonly SimRow[], range: { start: string; end: string }): string[] {
	const owned = assignMcOwnership(pageOf(rows, range), read);
	return rowsInRange(owned, { from: range.start, to: range.end }).map(
		(entry) => entry.owned.row.id,
	);
}

function check(rows: readonly SimRow[], first: string, last: string): string[] {
	const problems: string[] = [];
	const count = new Map<string, number>();
	const days = daysInRange({ start: first, end: last });
	for (const day of days)
		for (const id of listed(rows, { start: day, end: day }))
			count.set(id, (count.get(id) ?? 0) + 1);
	for (const row of rows)
		if (!count.has(row.id)) problems.push(`${row.id} ${row.time} listed on no day page`);
	for (let length = 2; length <= 3; length++)
		for (let from = 0; from + length <= days.length; from++) {
			const range = { start: days[from] as string, end: days[from + length - 1] as string };
			const ids = listed(rows, range);
			if (new Set(ids).size !== ids.length)
				problems.push(`twice in range ${range.start}..${range.end}`);
		}
	return problems;
}

describe('every row is listed on at least one day page, for an MC of 1..10 calendar days (D41 amendment)', () => {
	const START = '2026-09-10';
	const FIRST = addTradingDays(START, -3);
	const LAST = addTradingDays(START, 16);
	for (const days of [1, 2, 3, 4, 5, 6, 8, 10])
		for (const stepHours of [1, 5, 12, 30, 50])
			it(`MC of ${days} day(s), a row every ${stepHours} h, any start hour`, () => {
				const problems: string[] = [];
				for (let hour = 0; hour < 24; hour += 3) {
					const rows = chartWith(START, hour, days, stepHours);
					for (const problem of check(rows, FIRST, LAST))
						problems.push(`h${hour}: ${problem}`);
				}
				expect(problems).toEqual([]);
			});
});

describe('random MCs: sparse gaps, weekends, several MCs per chart (seeded)', () => {
	it('every row is listed on at least one day page and never twice within one range', () => {
		let seed = 20261210;
		const next = () => {
			seed = (seed * 1664525 + 1013904223) % 4294967296;
			return seed / 4294967296;
		};
		const problems: string[] = [];
		for (let round = 0; round < 40; round++) {
			const rows: SimRow[] = [];
			let minutes = 0;
			for (let mc = 0; mc < 4; mc++) {
				const count = 1 + Math.floor(next() * 12);
				for (let at = 0; at < count; at++) {
					minutes += Math.floor(next() * 70 * 60);
					const last = at === count - 1;
					rows.push({
						id: `r${rows.length}`,
						time: clockAt('2026-09-08', minutes),
						mcId: `mc${mc}`,
						mr: last && next() < 0.7 ? 'MCEND' : '1',
					});
				}
				minutes += Math.floor(next() * 12 * 60);
			}
			const first = addTradingDays('2026-09-08', -3);
			const last = addTradingDays(rows[rows.length - 1]?.time.slice(0, 10) as string, 4);
			for (const problem of check(rows, first, last))
				problems.push(`round ${round}: ${problem}`);
		}
		expect(problems).toEqual([]);
	});
});

describe('the reviewed MC: rows 12 Oct 18:00 .. 16 Oct 12:00 MCEND, one id (D41 review R1)', () => {
	const rows: SimRow[] = [];
	for (let at = 0; at <= 4 * 24 * 60 - 6 * 60; at += 6 * 60)
		rows.push({
			id: `r${rows.length}`,
			time: clockAt('2026-10-12', 18 * 60 + at),
			mcId: 'x',
			mr: '1',
		});
	rows.push({ id: 'end', time: '2026-10-16 12:00:00', mcId: 'x', mr: 'MCEND' });

	it('lists every row on at least one day page', () => {
		expect(check(rows, '2026-10-11', '2026-10-20')).toEqual([]);
	});

	it('lists the MCEND row on the last day whose page loads it, as tail; no page hides it for good', () => {
		const days = daysInRange({ start: '2026-10-11', end: '2026-10-20' });
		const pages = days.filter((day) => listed(rows, { start: day, end: day }).includes('end'));
		expect(pages.length).toBeGreaterThan(0);
		const owned = assignMcOwnership(
			pageOf(rows, { start: '2026-10-15', end: '2026-10-15' }),
			read,
		);
		expect(owned.find((entry) => entry.row.id === 'end')?.fallbackDay).toBe('2026-10-15');
	});

	it('a row some page already lists as own has no fallback day (nothing is listed twice by the fallback)', () => {
		const owned = assignMcOwnership(
			pageOf(rows, { start: '2026-10-13', end: '2026-10-13' }),
			read,
		);
		expect(
			owned
				.filter((entry) => entry.row.id !== 'end')
				.every((entry) => entry.fallbackDay === null),
		).toBe(true);
	});
});
