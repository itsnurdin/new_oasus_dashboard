import { describe, expect, it } from 'vitest';
import {
	DEFAULT_ZONE_NAME,
	isInTradingDay,
	isKnownZone,
	labelOf,
	tradingDayOf,
	windowOf,
	ZONE_RANGES,
	zoneOf,
	zoneRangesText,
	zoneSpecOf,
	zoneWindowText,
} from '@/lib/trading-day';

describe('ZONE_RANGES: the only table of zone boundaries', () => {
	it('holds Zone 1 (17:00 / 01:00 / 17:00) and Zone 2 (23:00 / 07:00 / 17:00)', () => {
		expect(ZONE_RANGES['Zone 1']).toMatchObject({
			name: 'Zone 1',
			dayStartHour: 17,
			postStartHour: 1,
			dayEndHour: 17,
		});
		expect(ZONE_RANGES['Zone 2']).toMatchObject({
			name: 'Zone 2',
			dayStartHour: 23,
			postStartHour: 7,
			dayEndHour: 17,
		});
	});

	it('is frozen, entry by entry', () => {
		expect(Object.isFrozen(ZONE_RANGES)).toBe(true);
		expect(Object.isFrozen(ZONE_RANGES['Zone 1'])).toBe(true);
		expect(Object.isFrozen(ZONE_RANGES['Zone 2'])).toBe(true);
	});

	it('defaults to Zone 1 and falls back to it for an unknown or missing name', () => {
		expect(DEFAULT_ZONE_NAME).toBe('Zone 1');
		expect(zoneSpecOf(undefined)).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf(null)).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf('')).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf('Zone 9')).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf('Zone 2')).toBe(ZONE_RANGES['Zone 2']);
	});

	it('knows exactly the stored names', () => {
		expect(isKnownZone('Zone 1')).toBe(true);
		expect(isKnownZone('Zone 2')).toBe(true);
		expect(isKnownZone('zone 2')).toBe(false);
		expect(isKnownZone(' Zone 2')).toBe(false);
		expect(isKnownZone('Zone 3')).toBe(false);
		expect(isKnownZone(undefined)).toBe(false);
	});

	it('names the open-question defaults as fields: Zone 2 has no owner-day join and no live stream', () => {
		expect(ZONE_RANGES['Zone 1']).toMatchObject({ ownerDayJoin: true, liveServed: true });
		expect(ZONE_RANGES['Zone 2']).toMatchObject({ ownerDayJoin: false, liveServed: false });
	});
});

describe('zoneOf(value, zone): Zone 1 stays the default', () => {
	it.each([
		['2026-09-07T16:59:59Z', 'PostZone'],
		['2026-09-07T17:00:00Z', 'PreZone'],
		['2026-09-07T22:59:59Z', 'PreZone'],
		['2026-09-07T23:00:00Z', 'PreZone'],
		['2026-09-08T00:59:59Z', 'PreZone'],
		['2026-09-08T01:00:00Z', 'PostZone'],
		['2026-09-08T06:59:59Z', 'PostZone'],
		['2026-09-08T07:00:00Z', 'PostZone'],
	])('%s -> %s with no zone, "Zone 1" and an unknown zone', (instant, expected) => {
		expect(zoneOf(instant)).toBe(expected);
		expect(zoneOf(instant, 'Zone 1')).toBe(expected);
		expect(zoneOf(instant, 'Zone 9')).toBe(expected);
		expect(zoneOf(instant, undefined)).toBe(expected);
	});
});

describe('zoneOf(value, "Zone 2"): PreZone 23:00-06:59, PostZone 07:00-16:59', () => {
	it.each([
		['2026-09-07T16:59:59Z', 'PostZone'],
		['2026-09-07T17:00:00Z', null],
		['2026-09-07T20:00:00Z', null],
		['2026-09-07T22:59:59Z', null],
		['2026-09-07T23:00:00Z', 'PreZone'],
		['2026-09-07T23:59:59Z', 'PreZone'],
		['2026-09-08T00:00:00Z', 'PreZone'],
		['2026-09-08T00:59:59Z', 'PreZone'],
		['2026-09-08T01:00:00Z', 'PreZone'],
		['2026-09-08T06:59:59Z', 'PreZone'],
		['2026-09-08T07:00:00Z', 'PostZone'],
		['2026-09-08T07:00:59Z', 'PostZone'],
		['2026-09-08T11:00:00Z', 'PostZone'],
		['2026-09-08T16:59:59Z', 'PostZone'],
		['2026-09-08T17:00:00Z', null],
	])('%s -> %s', (instant, expected) => {
		expect(zoneOf(instant, 'Zone 2')).toBe(expected);
	});
});

describe('windowOf(day, zone)', () => {
	it('Zone 1 (default and explicit) is [D-1 17:00, D 17:00)', () => {
		for (const window of [windowOf('2026-09-08'), windowOf('2026-09-08', 'Zone 1')]) {
			expect(window.start.toISOString()).toBe('2026-09-07T17:00:00.000Z');
			expect(window.end.toISOString()).toBe('2026-09-08T17:00:00.000Z');
		}
	});

	it('Zone 2 is [D-1 23:00, D 17:00)', () => {
		const { start, end } = windowOf('2026-09-08', 'Zone 2');
		expect(start.toISOString()).toBe('2026-09-07T23:00:00.000Z');
		expect(end.toISOString()).toBe('2026-09-08T17:00:00.000Z');
	});

	it('Zone 2 crosses a month and a year boundary on the calendar', () => {
		expect(windowOf('2026-09-01', 'Zone 2').start.toISOString()).toBe(
			'2026-08-31T23:00:00.000Z',
		);
		expect(windowOf('2027-01-01', 'Zone 2').start.toISOString()).toBe(
			'2026-12-31T23:00:00.000Z',
		);
	});

	it('isInTradingDay: Zone 2 excludes 22:59 of D-1 and 17:00 of D, includes 23:00 and 16:59', () => {
		const day = '2026-09-08';
		expect(isInTradingDay('2026-09-07T22:59:59Z', day, 'Zone 2')).toBe(false);
		expect(isInTradingDay('2026-09-07T23:00:00Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T16:59:59Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T17:00:00Z', day, 'Zone 2')).toBe(false);
		// the same instant of the dead window is inside Zone 1, outside Zone 2
		expect(isInTradingDay('2026-09-07T20:00:00Z', day)).toBe(true);
		expect(isInTradingDay('2026-09-07T20:00:00Z', day, 'Zone 2')).toBe(false);
	});
});

describe('the trading-day name is shared by both zones', () => {
	it.each([
		['2026-09-07T22:59:59Z', '2026-09-08'],
		['2026-09-07T23:00:00Z', '2026-09-08'],
		['2026-09-08T06:59:59Z', '2026-09-08'],
		['2026-09-08T07:00:00Z', '2026-09-08'],
		['2026-09-08T16:59:59Z', '2026-09-08'],
		['2026-09-08T17:00:00Z', '2026-09-09'],
	])('tradingDayOf(%s) = %s', (instant, day) => {
		expect(tradingDayOf(instant)).toBe(day);
	});

	it('the Zone 2 window edges map to D (start) and D+1 (end)', () => {
		const { start, end } = windowOf('2026-09-08', 'Zone 2');
		expect(tradingDayOf(start)).toBe('2026-09-08');
		expect(tradingDayOf(new Date(end.getTime() - 1))).toBe('2026-09-08');
		expect(tradingDayOf(end)).toBe('2026-09-09');
	});

	it('labelOf is unchanged (D-1 to D)', () => {
		expect(labelOf('2026-09-08')).toBe('7-8 Sep');
	});
});

describe('zone texts', () => {
	it('zoneWindowText: Zone 1 keeps the existing heading text, Zone 2 names its window', () => {
		expect(zoneWindowText()).toBe('trading day starts 17:00 ET');
		expect(zoneWindowText('Zone 1')).toBe('trading day starts 17:00 ET');
		expect(zoneWindowText('Zone 2')).toBe('Zone 2 window 23:00 -> 07:00 -> 17:00 ET');
	});

	it('zoneRangesText gives both ranges of the zone', () => {
		expect(zoneRangesText('Zone 1')).toBe('Prezone 17:00-00:59, Postzone 01:00-16:59');
		expect(zoneRangesText('Zone 2')).toBe('Prezone 23:00-06:59, Postzone 07:00-16:59');
	});

	it('never writes UTC', () => {
		for (const zone of ['Zone 1', 'Zone 2']) {
			expect(zoneWindowText(zone)).not.toMatch(/utc/i);
			expect(zoneRangesText(zone)).not.toMatch(/utc/i);
		}
	});
});
