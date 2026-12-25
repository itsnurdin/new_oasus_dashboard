import { describe, expect, it } from 'vitest';
import {
	addTradingDays,
	dayCutText,
	dayEndClockOf,
	dayLastMinuteOf,
	describeTradingDay,
	inExecuteTime,
	isInTradingDay,
	labelOf,
	tradingDayOf,
	windowOf,
	ZONE_NOT_CONFIGURED_TEXT,
	ZONE_RANGES,
	zoneOf,
	zoneRangesText,
	zoneSpecOf,
	zoneWindowText,
} from '@/lib/trading-day';

/** D-56: three 24 h zones by clock shift (0 / +6 / +12 h). */
const ZONES = ['Zone 1', 'Zone 2', 'Zone 3'];
const D = '2026-12-23';
const at = (clock: string) => `${clock.replace(' ', 'T')}:00Z`;
const minutesOf = (from: string, days: number) => {
	const start = Date.parse(at(from));
	return Array.from({ length: days * 1440 }, (_, index) => new Date(start + index * 60_000));
};

describe('zone table (D-56)', () => {
	it('Zone 3: +12 h, starts 05:00 on D, Postzone from 13:00, ends 05:00 of D+1; served live, orders read', () => {
		expect(ZONE_RANGES['Zone 3']).toEqual({
			name: 'Zone 3',
			configured: true,
			offsetHours: 12,
			dayStartHour: 5,
			startDateShift: 0,
			postStartHour: 13,
			dayEndHour: 5,
			executeFrom: '13:00',
			executeTo: '23:00',
			ownerDayJoin: true,
			liveServed: true,
			ordersTraded: true,
		});
		expect(Object.isFrozen(ZONE_RANGES['Zone 3'])).toBe(true);
	});

	it.each([
		['Zone 1', 0, -1, '01:00', '11:00'],
		['Zone 2', 6, -1, '07:00', '17:00'],
	])(
		'%s: offset, start date and execute time',
		(zone, offsetHours, startDateShift, executeFrom, executeTo) => {
			expect(zoneSpecOf(zone)).toMatchObject({
				offsetHours,
				startDateShift,
				executeFrom,
				executeTo,
			});
		},
	);
});

describe('trading day, window and phase per zone', () => {
	it.each([
		// [zone, clock, trading day, phase, in execute time]
		['Zone 1', '2026-12-22 16:59', '2026-12-22', 'PostZone', false],
		['Zone 1', '2026-12-22 17:00', D, 'PreZone', false],
		['Zone 1', '2026-12-23 00:59', D, 'PreZone', false],
		['Zone 1', '2026-12-23 01:00', D, 'PostZone', true],
		['Zone 1', '2026-12-23 11:00', D, 'PostZone', true],
		['Zone 1', '2026-12-23 11:01', D, 'PostZone', false],
		['Zone 1', '2026-12-23 16:59', D, 'PostZone', false],
		['Zone 1', '2026-12-23 17:00', '2026-12-24', 'PreZone', false],
		['Zone 2', '2026-12-22 22:59', '2026-12-22', 'PostZone', false],
		['Zone 2', '2026-12-22 23:00', D, 'PreZone', false],
		['Zone 2', '2026-12-23 06:59', D, 'PreZone', false],
		['Zone 2', '2026-12-23 07:00', D, 'PostZone', true],
		['Zone 2', '2026-12-23 17:00', D, 'PostZone', true],
		['Zone 2', '2026-12-23 17:01', D, 'PostZone', false],
		['Zone 2', '2026-12-23 22:59', D, 'PostZone', false],
		['Zone 2', '2026-12-23 23:00', '2026-12-24', 'PreZone', false],
		['Zone 3', '2026-12-23 04:59', '2026-12-22', 'PostZone', false],
		['Zone 3', '2026-12-23 05:00', D, 'PreZone', false],
		['Zone 3', '2026-12-23 12:59', D, 'PreZone', false],
		['Zone 3', '2026-12-23 13:00', D, 'PostZone', true],
		['Zone 3', '2026-12-23 23:00', D, 'PostZone', true],
		['Zone 3', '2026-12-23 23:01', D, 'PostZone', false],
		['Zone 3', '2026-12-24 00:00', D, 'PostZone', false],
		['Zone 3', '2026-12-24 04:59', D, 'PostZone', false],
		['Zone 3', '2026-12-24 05:00', '2026-12-24', 'PreZone', false],
	])('%s %s', (zone, clock, day, phase, execute) => {
		expect(tradingDayOf(at(clock), zone)).toBe(day);
		expect(isInTradingDay(at(clock), day, zone)).toBe(true);
		expect(zoneOf(at(clock), zone)).toBe(phase);
		expect(inExecuteTime(clock, zone)).toBe(execute);
		expect(inExecuteTime(`${clock}:59`, zone)).toBe(execute);
	});

	it('every minute of three days lies in exactly one trading day per zone: no dead window, 8 h Prezone, 601 execute minutes', () => {
		for (const zone of ZONES) {
			const counts = new Map<string, { all: number; pre: number; execute: number }>();
			for (const minute of minutesOf('2026-12-22 00:00', 4)) {
				const day = tradingDayOf(minute, zone) as string;
				const inside = [-1, 0, 1].filter((shift) =>
					isInTradingDay(minute, addTradingDays(day, shift), zone),
				);
				expect(inside).toEqual([0]);
				const known = counts.get(day) ?? { all: 0, pre: 0, execute: 0 };
				const phase = zoneOf(minute, zone);
				expect(phase).not.toBeNull();
				const execute = inExecuteTime(minute.toISOString(), zone);
				if (execute) expect(phase).toBe('PostZone');
				counts.set(day, {
					all: known.all + 1,
					pre: known.pre + (phase === 'PreZone' ? 1 : 0),
					execute: known.execute + (execute ? 1 : 0),
				});
			}
			for (const day of [D, '2026-12-24'])
				expect(counts.get(day)).toEqual({ all: 1440, pre: 480, execute: 601 });
		}
	});

	it('a zone is Zone 1 moved by its offset: same day and phase for the moved clock', () => {
		for (const [zone, hours] of [
			['Zone 2', 6],
			['Zone 3', 12],
		] as const) {
			for (const minute of minutesOf('2026-10-31 00:00', 2)) {
				const moved = new Date(minute.getTime() + hours * 3_600_000);
				expect(tradingDayOf(moved, zone)).toBe(tradingDayOf(minute));
				expect(zoneOf(moved, zone)).toBe(zoneOf(minute));
				expect(inExecuteTime(moved.toISOString(), zone)).toBe(
					inExecuteTime(minute.toISOString()),
				);
			}
		}
	});

	it('Zone 3 window is [D 05:00, D+1 05:00), also over a year end', () => {
		expect(windowOf('2026-12-31', 'Zone 3')?.start.toISOString()).toBe(
			'2026-12-31T05:00:00.000Z',
		);
		expect(windowOf('2026-12-31', 'Zone 3')?.end.toISOString()).toBe(
			'2027-01-01T05:00:00.000Z',
		);
	});

	it.each([
		['Zone 1', '2026-12-23 17:00:00', '2026-12-23 16:59', '17:00 ET'],
		['Zone 2', '2026-12-23 23:00:00', '2026-12-23 22:59', '23:00 ET'],
		['Zone 3', '2026-12-24 05:00:00', '2026-12-24 04:59', '05:00 ET'],
	])('%s: day end clock, last minute and cut text', (zone, end, last, cut) => {
		expect(dayEndClockOf(D, zone)).toBe(end);
		expect(dayLastMinuteOf(D, zone)).toBe(last);
		expect(dayCutText(zone)).toBe(cut);
	});
});

describe('day names', () => {
	it('Zone 1 and Zone 2 name both dates, Zone 3 its single date', () => {
		expect(labelOf(D)).toBe('22-23 Dec');
		expect(labelOf(D, 'Zone 1')).toBe('22-23 Dec');
		expect(labelOf(D, 'Zone 2')).toBe('22-23 Dec');
		expect(labelOf(D, 'Zone 3')).toBe('23 Dec');
		expect(labelOf('2026-12-01', 'Zone 2')).toBe('30 Nov-1 Dec');
		expect(labelOf('2026-12-01', 'Zone 3')).toBe('1 Dec');
		expect(describeTradingDay(D, 'Zone 3')).toBe('23 Dec (2026-12-23)');
		expect(describeTradingDay(D)).toBe('22-23 Dec (2026-12-23)');
	});
});

describe('texts name the three phases', () => {
	it('Zone 3 window and phases', () => {
		expect(zoneWindowText('Zone 3')).toBe('Zone 3 window 05:00 -> 13:00 -> 05:00 ET');
		expect(zoneRangesText('Zone 3')).toBe(
			'Prezone 05:00-12:59, Postzone 13:00-04:59 (real execute 13:00-23:00, extra time 23:01-04:59)',
		);
	});
});

describe('an unconfigured zone never borrows a clock', () => {
	it('has no day, window, phase, end or execute time, and keeps the ISO day as its name', () => {
		const zone = 'Zone 4';
		expect(tradingDayOf(at('2026-12-23 03:00'), zone)).toBeNull();
		expect(windowOf(D, zone)).toBeNull();
		expect(dayEndClockOf(D, zone)).toBeNull();
		expect(dayLastMinuteOf(D, zone)).toBeNull();
		expect(zoneOf(at('2026-12-23 03:00'), zone)).toBeNull();
		expect(inExecuteTime('2026-12-23 03:00', zone)).toBe(false);
		expect(labelOf(D, zone)).toBe(D);
		expect(describeTradingDay(D, zone)).toBe(D);
		expect(zoneRangesText(zone)).toBe(ZONE_NOT_CONFIGURED_TEXT);
		expect(dayCutText(zone)).toBe('day end');
	});

	it('a clock that does not parse is never in execute time', () => {
		expect(inExecuteTime('', 'Zone 1')).toBe(false);
		expect(inExecuteTime('03:00', 'Zone 1')).toBe(false);
	});
});
