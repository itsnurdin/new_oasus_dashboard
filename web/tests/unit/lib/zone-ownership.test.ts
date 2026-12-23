import { describe, expect, it } from 'vitest';
import {
	assignMcOwnership,
	dayOfClock,
	detectionPhaseOf,
	type McRowInput,
	ownerDayEndOf,
	ownerDayOfMc,
	rowsInRange,
	tailPlacementOf,
} from '@/lib/mc-ownership';
import { createOwnerIndex, ownerSpanOf } from '@/lib/sst-owner';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import { addTradingDays, windowOf } from '@/lib/trading-day';
import { calendarSpanOf, rangeLabel, spanDaysOf } from '@/lib/trading-range';
import type { SetStoryChart } from '@/types/sst';
import { chartWith, checkAllPartitions, clockAt, viewOf } from './range-partition';

/** D-56: the owner day, the tail rule and the loaded calendar span follow the day cut of the zone. */
const D = '2026-12-23';
const day = (start: string, end = start) => ({ start, end });
const row = (time: string, mcId: string, mr = '1', tpPdLtime = ''): McRowInput => ({
	time,
	mcId,
	mr,
	tpPdLtime,
});

describe('calendar span and range label', () => {
	it('loads the two dates of the day and one date on each side, in Zone 3 two dates before', () => {
		expect(calendarSpanOf(day(D))).toEqual({ from: '2026-12-21', to: '2026-12-24' });
		expect(calendarSpanOf(day(D), 'Zone 2')).toEqual({ from: '2026-12-21', to: '2026-12-24' });
		expect(calendarSpanOf(day(D), 'Zone 3')).toEqual({ from: '2026-12-21', to: '2026-12-25' });
		expect(spanDaysOf('Zone 9')).toEqual({ before: 2, after: 2 });
	});

	it.each([
		[undefined, 1],
		['Zone 2', 1],
		// Zone 3 starts on D itself: the page of D reads D+2, so the page of D+2 must read D (the MC start).
		['Zone 3', 2],
	])(
		'%s: the span holds the whole window plus %i date(s) before and one after',
		(zone, datesBefore) => {
			const window = windowOf(D, zone);
			const span = calendarSpanOf(day(D), zone);
			const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
			expect(addTradingDays(dateOf(window?.start.getTime() ?? 0), -datesBefore)).toBe(
				span.from,
			);
			expect(addTradingDays(dateOf((window?.end.getTime() ?? 0) - 1), 1)).toBe(span.to);
		},
	);

	it('names the days as in the zone', () => {
		expect(rangeLabel(day('2026-12-22', D), 'Zone 3')).toBe('22 Dec -> 23 Dec');
		expect(rangeLabel(day('2026-12-22', D), 'Zone 2')).toBe('21-22 Dec -> 22-23 Dec');
	});
});

describe('owner day and tail rule per zone', () => {
	it.each([
		// [zone, MC start, last normal minute, first tail minute]
		['Zone 1', '2026-12-22 18:00:00', '2026-12-23 16:59:00', '2026-12-23 17:00:00'],
		['Zone 2', '2026-12-22 23:30:00', '2026-12-23 22:59:00', '2026-12-23 23:00:00'],
		['Zone 3', '2026-12-23 05:10:00', '2026-12-24 04:59:00', '2026-12-24 05:00:00'],
	])(
		'%s: a row before the day end is normal, at the day end it is a tail row',
		(zone, start, normal, tail) => {
			expect(ownerDayOfMc(start, null, undefined, zone)).toBe(D);
			expect(ownerDayEndOf(D, zone)).toBe(tail);
			expect(detectionPhaseOf(normal, D, zone)).toBe('before');
			expect(detectionPhaseOf(tail, D, zone)).toBe('after');
			expect(tailPlacementOf(tail, start, zone)).toEqual({ ownerDay: D, phase: 'after' });
			const owned = assignMcOwnership(
				[row(start, 'a'), row(normal, 'a'), row(tail, 'a', 'MCEND')],
				(entry) => entry,
				zone,
			);
			const listed = rowsInRange(owned, { from: D, to: D }, { zone });
			expect(listed.map((entry) => entry.kind)).toEqual(['', '', 'tail']);
			const next = addTradingDays(D, 1);
			expect(rowsInRange(owned, { from: next, to: next }, { zone })).toEqual([]);
		},
	);

	it('Zone 2: an MC that starts in the extra time (17:00-22:59) belongs to D, not to D+1', () => {
		expect(ownerDayOfMc('2026-12-23 18:00:00', null, undefined, 'Zone 2')).toBe(D);
		expect(ownerDayOfMc('2026-12-23 18:00:00', null)).toBe('2026-12-24');
	});

	it('Zone 3: the TpPdL decides the day with the 05:00 cut', () => {
		expect(
			ownerDayOfMc('2026-12-23 05:20:00', '2026-12-23 04:50:00', undefined, 'Zone 3'),
		).toBe('2026-12-22');
	});

	it('an unconfigured zone has no trading day: its rows are listed in every range, never hidden', () => {
		expect(dayOfClock('2026-12-23 03:00:00', 'Zone 9')).toBeNull();
		expect(ownerDayEndOf(D, 'Zone 9')).toBeNull();
		const owned = assignMcOwnership(
			[row('2026-12-23 03:00:00', 'a'), row('2026-12-23 18:00:00', 'a')],
			(entry) => entry,
			'Zone 9',
		);
		expect(rowsInRange(owned, { from: D, to: D }, { zone: 'Zone 9' })).toHaveLength(2);
	});
});

describe('no row is lost or listed twice, for every partition of the days (D41), in Zone 2 and Zone 3', () => {
	const START = '2026-09-10';
	const FIRST = addTradingDays(START, -3);
	const LAST = addTradingDays(START, 16);
	for (const zone of ['Zone 2', 'Zone 3'])
		for (const days of [1, 2, 4, 8])
			it(`${zone}: MC of ${days} day(s)`, () => {
				const problems: string[] = [];
				for (const stepHours of [5, 30])
					for (let hour = 0; hour < 24; hour += 3)
						for (const problem of checkAllPartitions(
							chartWith(START, hour, days, stepHours),
							FIRST,
							LAST,
							[1, 2, 3, 7],
							2,
							zone,
						).failures)
							problems.push(`step${stepHours} h${hour} ${problem}`);
				expect(problems).toEqual([]);
			});

	/** The single-day pages (FIRST..LAST) that list each row whose clock starts with `clock`. */
	const pagesOf = (rows: ReturnType<typeof chartWith>, clock: string, zone: string) => {
		const pages: string[] = [];
		for (let page = FIRST; page <= LAST; page = addTradingDays(page, 1))
			for (const entry of viewOf(rows, day(page), 'hide', zone))
				if (entry.owned.row.input.time.startsWith(clock)) pages.push(page);
		return pages;
	};

	it('Zone 2: the 23:00 row of D+1 of a running MC is listed on the owner day only', () => {
		// The page of D reads the whole calendar date D+1 (API date_to = D+1), also the minutes after the 23:00 cut.
		const rows = chartWith(START, 2, 2, 1);
		expect(pagesOf(rows, '2026-09-11 23:00', 'Zone 2')).toEqual([START]);
	});

	it('Zone 3: an MC without a row on D+1 lists each row on exactly one page', () => {
		const rows = [
			{ id: 'a', input: row('2026-09-10 06:00:00', 'm') },
			{ id: 'b', input: row('2026-09-10 20:00:00', 'm') },
			{ id: 'c', input: row('2026-09-12 06:00:00', 'm') },
			{ id: 'd', input: row('2026-09-12 09:00:00', 'm', 'MCEND') },
		];
		for (const entry of rows)
			expect(pagesOf(rows, entry.input.time, 'Zone 3'), entry.id).toEqual([START]);
	});

	it('Zone 1 rows moved by the zone hours are listed on the same day with the same kind (short MC)', () => {
		const rows = chartWith(START, 15, 1, 2);
		const dayOf = (hours: number, zone?: string) => {
			const moved = rows.map((entry) => ({
				...entry,
				input: {
					...entry.input,
					time: clockAt(
						entry.input.time.slice(0, 10),
						Number(entry.input.time.slice(11, 13)) * 60 +
							Number(entry.input.time.slice(14, 16)) +
							hours * 60,
					),
				},
			}));
			return [START, addTradingDays(START, 1)].map((d) =>
				viewOf(moved, day(d), 'hide', zone).map((entry) => [
					entry.owned.row.id,
					entry.kind,
					entry.day,
				]),
			);
		};
		expect(dayOf(6, 'Zone 2')).toEqual(dayOf(0));
		expect(dayOf(12, 'Zone 3')).toEqual(dayOf(0));
	});
});

describe('owner day of an sst record per zone', () => {
	it('reads the pipeline dates of the last clock window: Zone 3 needs one date more', () => {
		expect(ownerSpanOf(day(D))).toEqual({ from: '2026-12-18', to: '2026-12-26' });
		expect(ownerSpanOf(day(D), 'Zone 2')).toEqual({ from: '2026-12-18', to: '2026-12-26' });
		expect(ownerSpanOf(day(D), 'Zone 3')).toEqual({ from: '2026-12-18', to: '2026-12-27' });
	});

	const rows = [row('2026-12-23 09:00:00', 'a'), row('2026-12-23 23:30:00', 'a', 'MCEND')];
	const decide = (zone?: string) =>
		createOwnerIndex({ rows, loadedFrom: '2026-12-20', truncated: false, zone }).decide(
			'2026-12-23T23:30:00+00:00',
		);
	it('23:30 of an MC that started at 09:00 moves in Zone 1 and Zone 2, and is its own day in Zone 3', () => {
		expect(decide()).toMatchObject({ clockDay: '2026-12-24', ownerDay: D, moved: true });
		expect(decide('Zone 2')).toMatchObject({
			clockDay: '2026-12-24',
			ownerDay: D,
			moved: true,
		});
		expect(decide('Zone 3')).toMatchObject({ clockDay: D, ownerDay: D, moved: false });
	});

	it('the mark and the pointer carry the zone only when it is not Zone 1 (their texts name its days)', () => {
		const chart = {
			key: 'peth',
			chart: { id: 'peth' },
			pair: 'poly-ethusd',
			records: [{ id: 1, timestamp: '2026-12-24T05:30:00+00:00', status: null }],
			latestStatus: 'None',
		} as unknown as SetStoryChart;
		const own = { ...chart, records: [] } as SetStoryChart;
		const late = [row('2026-12-23 09:00:00', 'a'), row('2026-12-24 05:30:00', 'a', 'MCEND')];
		const next = '2026-12-24';
		const result = ownerDaysOf({
			days: [D, next],
			clock: new Map([
				[D, [own]],
				[next, [chart]],
			]),
			rows: { peth: late },
			loadedFrom: '2026-12-20',
			capped: [],
			zone: 'Zone 3',
		});
		expect(result.get(D)?.charts[0].records[0]?.displayOwner).toMatchObject({
			ownerDay: D,
			clockDay: next,
			zone: 'Zone 3',
		});
		expect(result.get(next)?.charts[0].pointers?.[0]).toMatchObject({
			ownerDay: D,
			zone: 'Zone 3',
		});
	});
});
