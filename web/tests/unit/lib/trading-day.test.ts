import { describe, expect, it } from 'vitest';
import {
	describeTradingDay,
	formatEtDateTime,
	formatEtTime,
	isInTradingDay,
	isTradingDay,
	labelOf,
	tradingDayOf,
	windowOf,
	zoneOf,
} from '@/lib/trading-day';

describe('tradingDayOf: D = [D-1 17:00Z, D 17:00Z)', () => {
	it.each([
		['2026-09-07T16:59:59Z', '2026-09-07'],
		['2026-09-07T17:00:00Z', '2026-09-08'],
		['2026-09-07T23:59:59Z', '2026-09-08'],
		['2026-09-08T00:00:00Z', '2026-09-08'],
		['2026-09-08T00:59:00Z', '2026-09-08'],
		['2026-09-08T01:00:00Z', '2026-09-08'],
		['2026-09-08T02:55:00+00:00', '2026-09-08'],
		['2026-09-08T16:59:59.999Z', '2026-09-08'],
		['2026-09-08T17:00:00Z', '2026-09-09'],
		['2026-08-31T17:00:00Z', '2026-09-01'],
		['2026-12-31T17:00:00Z', '2027-01-01'],
	])('%s -> %s', (instant, day) => {
		expect(tradingDayOf(instant)).toBe(day);
	});

	it('converts an offset instant to UTC before rolling (never the local clock)', () => {
		// 16:30 at UTC-2 is 18:30Z, after the 17:00Z roll.
		expect(tradingDayOf('2026-09-08T16:30:00-02:00')).toBe('2026-09-09');
		// 00:30 at UTC+7 is 17:30Z of the previous calendar day.
		expect(tradingDayOf('2026-09-08T00:30:00+07:00')).toBe('2026-09-08');
	});

	it('rejects an invalid instant', () => {
		expect(() => tradingDayOf('not a date')).toThrow(RangeError);
	});
});

describe('labelOf: "D-1 to D"', () => {
	it.each([
		['2026-09-08', '7-8 Sep'],
		['2026-09-30', '29-30 Sep'],
		['2026-09-01', '31 Aug-1 Sep'],
		['2027-01-01', '31 Dec-1 Jan'],
		['2028-03-01', '29 Feb-1 Mar'],
	])('%s -> %s', (day, label) => {
		expect(labelOf(day)).toBe(label);
	});

	it('describes a day with its ISO date', () => {
		expect(describeTradingDay('2026-09-08')).toBe('7-8 Sep (2026-09-08)');
	});

	it('rejects a non-date string', () => {
		expect(() => labelOf('2026-02-30')).toThrow(RangeError);
	});
});

describe('zoneOf: PreZone 17:00-00:59, PostZone 01:00-16:59 (ET clock)', () => {
	it.each([
		['2026-09-07T16:59:59Z', 'PostZone'],
		['2026-09-07T17:00:00Z', 'PreZone'],
		['2026-09-07T23:00:00Z', 'PreZone'],
		['2026-09-08T00:59:00Z', 'PreZone'],
		['2026-09-08T00:59:59Z', 'PreZone'],
		['2026-09-08T01:00:00Z', 'PostZone'],
		['2026-09-08T13:00:00Z', 'PostZone'],
	])('%s -> %s', (instant, zone) => {
		expect(zoneOf(instant)).toBe(zone);
	});
});

describe('windowOf', () => {
	it('is half-open [D-1 17:00Z, D 17:00Z)', () => {
		const { start, end } = windowOf('2026-09-08');
		expect(start.toISOString()).toBe('2026-09-07T17:00:00.000Z');
		expect(end.toISOString()).toBe('2026-09-08T17:00:00.000Z');
		expect(isInTradingDay('2026-09-07T17:00:00Z', '2026-09-08')).toBe(true);
		expect(isInTradingDay('2026-09-08T17:00:00Z', '2026-09-08')).toBe(false);
		expect(isInTradingDay('2026-09-07T16:59:59Z', '2026-09-08')).toBe(false);
	});

	it('agrees with tradingDayOf on both edges', () => {
		const { start, end } = windowOf('2026-09-08');
		expect(tradingDayOf(start)).toBe('2026-09-08');
		expect(tradingDayOf(new Date(end.getTime() - 1))).toBe('2026-09-08');
		expect(tradingDayOf(end)).toBe('2026-09-09');
	});
});

describe('isTradingDay and ET formatting', () => {
	it.each([
		['2026-09-08', true],
		['2026-9-8', false],
		['2026-02-29', false],
		['2028-02-29', true],
		['', false],
	])('isTradingDay(%s) = %s', (value, expected) => {
		expect(isTradingDay(value)).toBe(expected);
	});

	it('formats the stored clock as-is and labels it ET (D19), never UTC', () => {
		expect(formatEtTime('2026-09-08T02:55:00+00:00')).toBe('02:55');
		expect(formatEtDateTime('2026-09-08T02:55:00+00:00')).toBe('2026-09-08 02:55 ET');
	});
});

/**
 * D50: ET is EST (UTC-5) from 1 Nov 2026. The stored clock is the ET wall clock, so the 17:00 roll is read on that clock
 * and does not move with the US DST change (no fixed UTC-4, no zone lookup).
 */
describe('November 2026 (ET = EST, TD 11-02 .. 11-30)', () => {
	it.each([
		['2026-11-01T16:59:59Z', '2026-11-01'],
		['2026-11-01T17:00:00Z', '2026-11-02'],
		['2026-11-02T08:00:00Z', '2026-11-02'],
		['2026-11-02T16:59:59Z', '2026-11-02'],
		['2026-11-02T17:00:00Z', '2026-11-03'],
		['2026-11-30T16:59:00Z', '2026-11-30'],
		['2026-11-30T17:00:00Z', '2026-12-01'],
	])('stored clock %s -> trading day %s', (clock, day) => {
		expect(tradingDayOf(clock)).toBe(day);
	});

	it('TD 11-02 is the clock window [1 Nov 17:00, 2 Nov 17:00), 24 h, labelled "1-2 Nov"', () => {
		const { start, end } = windowOf('2026-11-02');
		expect(start.toISOString()).toBe('2026-11-01T17:00:00.000Z');
		expect(end.toISOString()).toBe('2026-11-02T17:00:00.000Z');
		expect(end.getTime() - start.getTime()).toBe(24 * 60 * 60 * 1000);
		expect(labelOf('2026-11-02')).toBe('1-2 Nov');
		expect(describeTradingDay('2026-11-02')).toBe('1-2 Nov (2026-11-02)');
	});

	it('TD 11-01, the gap day, is a plain 24 h clock window "31 Oct-1 Nov"', () => {
		const { start, end } = windowOf('2026-11-01');
		expect(start.toISOString()).toBe('2026-10-31T17:00:00.000Z');
		expect(end.toISOString()).toBe('2026-11-01T17:00:00.000Z');
		expect(labelOf('2026-11-01')).toBe('31 Oct-1 Nov');
	});

	it('zones and the ET text follow the stored clock, in the repeated 01:00 hour as well', () => {
		expect(zoneOf('2026-11-01T17:00:00Z')).toBe('PreZone');
		expect(zoneOf('2026-11-02T00:59:00Z')).toBe('PreZone');
		expect(zoneOf('2026-11-02T01:00:00Z')).toBe('PostZone');
		expect(zoneOf('2026-11-02T16:59:00Z')).toBe('PostZone');
		expect(formatEtDateTime('2026-11-01T22:00:00Z')).toBe('2026-11-01 22:00 ET');
		expect(isInTradingDay('2026-11-01T17:00:00Z', '2026-11-02')).toBe(true);
		expect(isInTradingDay('2026-11-01T16:59:00Z', '2026-11-02')).toBe(false);
	});
});
