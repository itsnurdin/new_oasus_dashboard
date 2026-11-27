import { describe, expect, it } from 'vitest';
import {
	formatInTimezone,
	parseWallClock,
	SOURCE_ZONES,
	timezoneLabel,
	toZonedView,
	zoneAbbreviationOf,
} from '@/lib/timezone';

const iso = (date: Date | null) => date?.toISOString() ?? null;

describe('SOURCE_ZONES: the zone each market-data variant stores its time in', () => {
	it('newyork is IANA America/New_York, mexico is fixed -06:00, rio is fixed -03:00', () => {
		expect(SOURCE_ZONES.newyork).toMatchObject({ kind: 'iana', iana: 'America/New_York' });
		expect(SOURCE_ZONES.mexico).toMatchObject({ kind: 'fixed', offsetMinutes: -360 });
		expect(SOURCE_ZONES.rio).toMatchObject({ kind: 'fixed', offsetMinutes: -180 });
		expect(Object.keys(SOURCE_ZONES)).toEqual(['newyork', 'mexico', 'rio']);
	});
});

describe('parseWallClock: wire time is wall clock of the variant zone', () => {
	it('reads the live sample: fx_btcusd_result 2026-11-26 20:18 New York = 2026-11-27 01:18 UTC', () => {
		expect(iso(parseWallClock('2026-11-26 20:18:00', 'newyork'))).toBe(
			'2026-11-27T01:18:00.000Z',
		);
	});

	it('reads the other live samples: _utcmin6 19:18 and _utcmin3 21:03 are the same UTC minute', () => {
		expect(iso(parseWallClock('2026-11-26 19:18:00', 'mexico'))).toBe(
			'2026-11-27T01:18:00.000Z',
		);
		expect(iso(parseWallClock('2026-11-26 21:03:00', 'rio'))).toBe('2026-11-27T00:03:00.000Z');
	});

	it('uses EST (UTC-5) in winter and EDT (UTC-4) in summer', () => {
		expect(iso(parseWallClock('2026-01-15 12:00:00', 'newyork'))).toBe(
			'2026-01-15T17:00:00.000Z',
		);
		expect(iso(parseWallClock('2026-07-01 12:00:00', 'newyork'))).toBe(
			'2026-07-01T16:00:00.000Z',
		);
	});

	it('keeps fixed offsets all year for mexico and rio', () => {
		expect(iso(parseWallClock('2026-01-15 12:00:00', 'mexico'))).toBe(
			'2026-01-15T18:00:00.000Z',
		);
		expect(iso(parseWallClock('2026-07-01 12:00:00', 'mexico'))).toBe(
			'2026-07-01T18:00:00.000Z',
		);
		expect(iso(parseWallClock('2026-07-01 12:00:00', 'rio'))).toBe('2026-07-01T15:00:00.000Z');
	});

	it('switches at spring-forward 2026-03-08 (02:00 EST jumps to 03:00 EDT = 07:00Z)', () => {
		expect(iso(parseWallClock('2026-03-08 01:59:59', 'newyork'))).toBe(
			'2026-03-08T06:59:59.000Z',
		);
		expect(iso(parseWallClock('2026-03-08 03:00:00', 'newyork'))).toBe(
			'2026-03-08T07:00:00.000Z',
		);
	});

	it('shifts a time inside the spring-forward gap (02:30) forward by one hour', () => {
		expect(iso(parseWallClock('2026-03-08 02:30:00', 'newyork'))).toBe(
			'2026-03-08T07:30:00.000Z',
		);
	});

	it('resolves an ambiguous fall-back time (2026-11-01 01:30) to the earliest occurrence (EDT)', () => {
		// 01:30 happens twice: 05:30Z (EDT, first) and 06:30Z (EST, second). The earliest wins.
		expect(iso(parseWallClock('2026-11-01 01:30:00', 'newyork'))).toBe(
			'2026-11-01T05:30:00.000Z',
		);
		expect(iso(parseWallClock('2026-11-01 00:59:00', 'newyork'))).toBe(
			'2026-11-01T04:59:00.000Z',
		);
		expect(iso(parseWallClock('2026-11-01 02:00:00', 'newyork'))).toBe(
			'2026-11-01T07:00:00.000Z',
		);
	});

	it('accepts HH:MM, a T separator and fractional seconds', () => {
		expect(iso(parseWallClock('2026-11-26 20:18', 'newyork'))).toBe('2026-11-27T01:18:00.000Z');
		expect(iso(parseWallClock('2026-11-26T20:18:00', 'newyork'))).toBe(
			'2026-11-27T01:18:00.000Z',
		);
		expect(iso(parseWallClock('2026-11-26 20:18:00.5', 'newyork'))).toBe(
			'2026-11-27T01:18:00.500Z',
		);
	});

	it('honours an explicit offset or Z over the variant zone', () => {
		expect(iso(parseWallClock('2026-09-08T01:00:00+02:00', 'newyork'))).toBe(
			'2026-09-07T23:00:00.000Z',
		);
		expect(iso(parseWallClock('2026-09-08 01:00:00Z', 'rio'))).toBe('2026-09-08T01:00:00.000Z');
	});

	it('returns null for text it cannot read, a missing value or an impossible date', () => {
		expect(parseWallClock('not a time', 'newyork')).toBeNull();
		expect(parseWallClock(null, 'newyork')).toBeNull();
		expect(parseWallClock('2026-02-30 10:00:00', 'newyork')).toBeNull();
		expect(parseWallClock('2026-11-26 25:00:00', 'newyork')).toBeNull();
	});
});

describe('formatInTimezone: wall clock of an instant in a display zone', () => {
	it.each([
		['newyork', '2026-11-27T01:18:00Z', '2026-11-26 20:18:00'],
		['newyork', '2026-07-01T09:55:00Z', '2026-07-01 05:55:00'],
		['mexico', '2026-11-27T01:18:00Z', '2026-11-26 19:18:00'],
		['rio', '2026-11-27T01:18:00Z', '2026-11-26 22:18:00'],
	] as const)('%s at %s', (tz, instant, expected) => {
		expect(formatInTimezone(instant, tz)).toBe(expected);
	});

	it('prints 00, never 24, at local midnight', () => {
		expect(formatInTimezone('2026-11-26T05:00:00Z', 'newyork')).toBe('2026-11-26 00:00:00');
	});

	it('throws a RangeError for an invalid instant', () => {
		expect(() => formatInTimezone('not a date', 'newyork')).toThrow(RangeError);
	});
});

describe('zoneAbbreviationOf and timezoneLabel', () => {
	it('names EST / EDT for New York and the fixed offset for mexico and rio', () => {
		expect(zoneAbbreviationOf('2026-11-27T01:18:00Z', 'newyork')).toBe('EST, UTC-5');
		expect(zoneAbbreviationOf('2026-07-01T16:00:00Z', 'newyork')).toBe('EDT, UTC-4');
		expect(zoneAbbreviationOf('2026-11-27T01:18:00Z', 'mexico')).toBe('UTC-6');
		expect(zoneAbbreviationOf('2026-07-01T16:00:00Z', 'rio')).toBe('UTC-3');
	});

	it('labels the zone for a header', () => {
		expect(timezoneLabel('newyork', '2026-11-27T01:18:00Z')).toBe('New York (EST, UTC-5)');
		expect(timezoneLabel('newyork', '2026-07-01T16:00:00Z')).toBe('New York (EDT, UTC-4)');
		expect(timezoneLabel('mexico', '2026-11-27T01:18:00Z')).toBe('Mexico (UTC-6)');
		expect(timezoneLabel('rio', '2026-11-27T01:18:00Z')).toBe('Rio (UTC-3)');
	});
});

describe('toZonedView: wire time verbatim, its zone, and the derived UTC', () => {
	it('shows the wire text unchanged for its own zone', () => {
		expect(toZonedView('2026-11-26 20:18:00', 'newyork')).toEqual({
			local: '2026-11-26 20:18:00',
			offset: 'EST, UTC-5',
			utc: '2026-11-27 01:18:00 UTC',
		});
	});

	it('keeps the wire text of mexico and rio and derives the same UTC rules', () => {
		expect(toZonedView('2026-11-26 19:18:00', 'mexico')).toEqual({
			local: '2026-11-26 19:18:00',
			offset: 'UTC-6',
			utc: '2026-11-27 01:18:00 UTC',
		});
		expect(toZonedView('2026-11-26 21:03:00', 'rio')?.utc).toBe('2026-11-27 00:03:00 UTC');
	});

	it('re-expresses the instant in another display zone (Single Story switch)', () => {
		expect(toZonedView('2026-11-26 20:18:00', 'newyork', 'rio')).toEqual({
			local: '2026-11-26 22:18:00',
			offset: 'UTC-3',
			utc: '2026-11-27 01:18:00 UTC',
		});
	});

	it('returns null when the wire text cannot be read', () => {
		expect(toZonedView('garbage', 'newyork')).toBeNull();
		expect(toZonedView(null, 'newyork')).toBeNull();
	});
});
