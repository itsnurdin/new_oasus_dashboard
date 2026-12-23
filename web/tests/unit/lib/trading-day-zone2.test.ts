import { describe, expect, it } from 'vitest';
// D-56: the Zone 2 day is 24 h long, [D-1 23:00, D 23:00); the old 17:00 end and its dead window 17:00-22:59 are gone.
import {
	DEFAULT_ZONE_NAME,
	isDefaultZone,
	isInTradingDay,
	isKnownZone,
	labelOf,
	nonDefaultZone,
	tradingDayOf,
	windowOf,
	ZONE_NOT_CONFIGURED_TEXT,
	ZONE_RANGES,
	zoneOf,
	zoneRangesText,
	zoneSpecOf,
	zoneWindowText,
} from '@/lib/trading-day';

describe('ZONE_RANGES: the only table of zone boundaries', () => {
	it('holds Zone 1 (17:00 / 01:00 / 17:00) and Zone 2 (23:00 / 07:00 / 23:00, D-56)', () => {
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
			dayEndHour: 23,
		});
	});

	it('is frozen, entry by entry', () => {
		expect(Object.isFrozen(ZONE_RANGES)).toBe(true);
		expect(Object.isFrozen(ZONE_RANGES['Zone 1'])).toBe(true);
		expect(Object.isFrozen(ZONE_RANGES['Zone 2'])).toBe(true);
	});

	it('defaults to Zone 1 for a missing or empty name, and never for an unknown one', () => {
		expect(DEFAULT_ZONE_NAME).toBe('Zone 1');
		expect(zoneSpecOf(undefined)).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf(null)).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf('')).toBe(ZONE_RANGES['Zone 1']);
		expect(zoneSpecOf('Zone 2')).toBe(ZONE_RANGES['Zone 2']);
		expect(zoneSpecOf('Zone 9')).not.toBe(ZONE_RANGES['Zone 1']);
	});

	it('marks the registry zones configured and every other name unconfigured with nothing switched on', () => {
		expect(zoneSpecOf('Zone 1').configured).toBe(true);
		expect(zoneSpecOf('Zone 2').configured).toBe(true);
		for (const name of [
			'Zone 4',
			'Zone 8',
			'Zone 9',
			'zone 1',
			' Zone 1',
			'constructor',
			'__proto__',
		]) {
			const spec = zoneSpecOf(name);
			expect(spec).toMatchObject({
				name,
				configured: false,
				ownerDayJoin: false,
				liveServed: false,
				ordersTraded: false,
			});
			expect(spec).not.toHaveProperty('dayStartHour');
		}
	});

	it('knows the default zone and the value a request carries', () => {
		expect(isDefaultZone(undefined)).toBe(true);
		expect(isDefaultZone(null)).toBe(true);
		expect(isDefaultZone('')).toBe(true);
		expect(isDefaultZone('Zone 1')).toBe(true);
		expect(isDefaultZone('Zone 2')).toBe(false);
		expect(isDefaultZone('zone 1')).toBe(false);
		expect(nonDefaultZone(undefined)).toBeUndefined();
		expect(nonDefaultZone('Zone 1')).toBeUndefined();
		expect(nonDefaultZone('Zone 2')).toBe('Zone 2');
		expect(nonDefaultZone('Zone 9')).toBe('Zone 9');
		expect(nonDefaultZone(' Zone 2')).toBe(' Zone 2');
	});

	it('knows exactly the stored names', () => {
		expect(isKnownZone('Zone 1')).toBe(true);
		expect(isKnownZone('Zone 2')).toBe(true);
		expect(isKnownZone('zone 2')).toBe(false);
		expect(isKnownZone(' Zone 2')).toBe(false);
		expect(isKnownZone('Zone 3')).toBe(true);
		expect(isKnownZone('Zone 4')).toBe(false);
		expect(isKnownZone(undefined)).toBe(false);
	});

	it('names the page switches: Zone 2 joins the owner day, its live stream is dark and its orders are traded (D72)', () => {
		expect(ZONE_RANGES['Zone 1']).toMatchObject({
			ownerDayJoin: true,
			liveServed: true,
			ordersTraded: true,
		});
		expect(ZONE_RANGES['Zone 2']).toMatchObject({
			ownerDayJoin: true,
			liveServed: false,
			ordersTraded: true,
		});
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
	])('%s -> %s with no zone and "Zone 1"', (instant, expected) => {
		expect(zoneOf(instant)).toBe(expected);
		expect(zoneOf(instant, 'Zone 1')).toBe(expected);
		expect(zoneOf(instant, undefined)).toBe(expected);
	});

	it('an unconfigured zone has no PreZone / PostZone split at all (never the Zone 1 one)', () => {
		for (const instant of [
			'2026-09-07T17:00:00Z',
			'2026-09-08T03:00:00Z',
			'2026-09-08T12:00:00Z',
		]) {
			expect(zoneOf(instant, 'Zone 9')).toBeNull();
		}
	});
});

describe('zoneOf(value, "Zone 2"): PreZone 23:00-06:59, PostZone 07:00-22:59 (D-56)', () => {
	it.each([
		['2026-09-07T16:59:59Z', 'PostZone'],
		['2026-09-07T17:00:00Z', 'PostZone'],
		['2026-09-07T20:00:00Z', 'PostZone'],
		['2026-09-07T22:59:59Z', 'PostZone'],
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
		['2026-09-08T17:00:00Z', 'PostZone'],
	])('%s -> %s', (instant, expected) => {
		expect(zoneOf(instant, 'Zone 2')).toBe(expected);
	});
});

describe('windowOf(day, zone)', () => {
	it('an unconfigured zone has no window; isInTradingDay is false for it (pages must not filter by it)', () => {
		expect(windowOf('2026-09-08', 'Zone 9')).toBeNull();
		expect(isInTradingDay('2026-09-08T03:00:00Z', '2026-09-08', 'Zone 9')).toBe(false);
	});

	it('Zone 1 (default and explicit) is [D-1 17:00, D 17:00)', () => {
		for (const window of [windowOf('2026-09-08'), windowOf('2026-09-08', 'Zone 1')]) {
			expect(window?.start.toISOString()).toBe('2026-09-07T17:00:00.000Z');
			expect(window?.end.toISOString()).toBe('2026-09-08T17:00:00.000Z');
		}
	});

	it('Zone 2 is [D-1 23:00, D 23:00) (D-56)', () => {
		const { start, end } = windowOf('2026-09-08', 'Zone 2') ?? {
			start: new Date(0),
			end: new Date(0),
		};
		expect(start.toISOString()).toBe('2026-09-07T23:00:00.000Z');
		expect(end.toISOString()).toBe('2026-09-08T23:00:00.000Z');
	});

	it('Zone 2 crosses a month and a year boundary on the calendar', () => {
		expect(windowOf('2026-09-01', 'Zone 2')?.start.toISOString()).toBe(
			'2026-08-31T23:00:00.000Z',
		);
		expect(windowOf('2027-01-01', 'Zone 2')?.start.toISOString()).toBe(
			'2026-12-31T23:00:00.000Z',
		);
	});

	it('isInTradingDay: Zone 2 excludes 22:59 of D-1 and 23:00 of D, includes 23:00 of D-1 and 22:59 of D (D-56)', () => {
		const day = '2026-09-08';
		expect(isInTradingDay('2026-09-07T22:59:59Z', day, 'Zone 2')).toBe(false);
		expect(isInTradingDay('2026-09-07T23:00:00Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T16:59:59Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T17:00:00Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T22:59:59Z', day, 'Zone 2')).toBe(true);
		expect(isInTradingDay('2026-09-08T23:00:00Z', day, 'Zone 2')).toBe(false);
		// 20:00 of D-1 is inside D for Zone 1 and still D-1 for Zone 2
		expect(isInTradingDay('2026-09-07T20:00:00Z', day)).toBe(true);
		expect(isInTradingDay('2026-09-07T20:00:00Z', day, 'Zone 2')).toBe(false);
	});
});

describe('the trading day of a clock value without a zone is the Zone 1 day', () => {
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

	it('the Zone 2 window edges map to D (start) and D+1 (end) on the Zone 2 clock (D-56)', () => {
		const { start, end } = windowOf('2026-09-08', 'Zone 2') ?? {
			start: new Date(0),
			end: new Date(0),
		};
		expect(tradingDayOf(start, 'Zone 2')).toBe('2026-09-08');
		expect(tradingDayOf(new Date(end.getTime() - 1), 'Zone 2')).toBe('2026-09-08');
		expect(tradingDayOf(end, 'Zone 2')).toBe('2026-09-09');
	});

	it('labelOf is unchanged (D-1 to D)', () => {
		expect(labelOf('2026-09-08')).toBe('7-8 Sep');
	});
});

describe('zone texts', () => {
	it('zoneWindowText: Zone 1 keeps the existing heading text, Zone 2 names its window', () => {
		expect(zoneWindowText()).toBe('trading day starts 17:00 ET');
		expect(zoneWindowText('Zone 1')).toBe('trading day starts 17:00 ET');
		expect(zoneWindowText('Zone 2')).toBe('Zone 2 window 23:00 -> 07:00 -> 23:00 ET');
	});

	it('zoneRangesText gives both ranges of the zone', () => {
		expect(zoneRangesText('Zone 1')).toBe(
			'Prezone 17:00-00:59, Postzone 01:00-16:59 (real execute 01:00-11:00, extra time 11:01-16:59)',
		);
		expect(zoneRangesText('Zone 2')).toBe(
			'Prezone 23:00-06:59, Postzone 07:00-22:59 (real execute 07:00-17:00, extra time 17:01-22:59)',
		);
	});

	it('an unconfigured zone says that its window is not configured', () => {
		expect(zoneWindowText('Zone 9')).toBe(`Zone 9: ${ZONE_NOT_CONFIGURED_TEXT}`);
		expect(zoneRangesText('Zone 9')).toBe(ZONE_NOT_CONFIGURED_TEXT);
		expect(ZONE_NOT_CONFIGURED_TEXT).toBe('window for this zone is not configured');
	});

	it('never writes UTC', () => {
		for (const zone of ['Zone 1', 'Zone 2', 'Zone 9']) {
			expect(zoneWindowText(zone)).not.toMatch(/utc/i);
			expect(zoneRangesText(zone)).not.toMatch(/utc/i);
		}
	});
});
