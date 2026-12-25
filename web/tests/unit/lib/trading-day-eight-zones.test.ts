import { describe, expect, it } from 'vitest';
import {
	addTradingDays,
	inExecuteTime,
	isInTradingDay,
	labelOf,
	tradingDayOf,
	windowOf,
	ZONE_RANGES,
	zoneOf,
	zonePhasesOf,
	zoneSpecOf,
} from '@/lib/trading-day';
import fixture from './fixtures/zones_v1.json';

/** D-62: eight 24 h zones. The fixture is a byte-identical copy of the frozen table shared by the OASUS repositories. */
const NEW_ZONES = ['Zone 0', 'Zone 0.5', 'Zone 1.5', 'Zone 2.5', 'Zone 3.5'];
const D = '2026-12-23';
const at = (clock: string) => `${clock.replace(' ', 'T')}:00Z`;

describe('zone table against the shared fixture', () => {
	it('holds exactly the eight zones in order', () => {
		expect(Object.keys(ZONE_RANGES)).toEqual(fixture.zones.map((zone) => zone.name));
	});

	it.each(fixture.zones)('$name: offset, clocks and trading-day shift', (zone) => {
		expect(zoneSpecOf(zone.name)).toMatchObject({
			configured: true,
			offsetHours: zone.offset_hours,
			dayStartHour: Number(zone.day_start.slice(0, 2)),
			postStartHour: Number(zone.post_start.slice(0, 2)),
			dayEndHour: Number(zone.day_start.slice(0, 2)),
			executeFrom: zone.execute_start,
			executeTo: zone.execute_end,
		});
		const start = windowOf(D, zone.name)?.start as Date;
		expect(start.toISOString().slice(11, 16)).toBe(zone.day_start);
		const shifted = new Date(start.getTime() + zone.trading_day_shift_hours * 3_600_000);
		expect(shifted.toISOString()).toBe(`${D}T00:00:00.000Z`);
	});

	it.each(NEW_ZONES)('%s is served live and reads its demo orders', (name) => {
		expect(ZONE_RANGES[name]).toMatchObject({
			ownerDayJoin: true,
			liveServed: true,
			ordersTraded: true,
		});
	});

	it('the ledger is read for every zone of the table, never for an unknown zone', () => {
		const traded = Object.values(ZONE_RANGES).filter((spec) => spec.ordersTraded);
		expect(traded.map((spec) => spec.name)).toEqual(fixture.zones.map((zone) => zone.name));
		expect(zoneSpecOf('Zone 9').ordersTraded).toBe(false);
	});
});

describe('every minute, all eight zones', () => {
	it.each(fixture.zones)(
		'$name: one day per minute, 8 h Prezone, 601 execute minutes',
		(zone) => {
			const counts = new Map<string, { all: number; pre: number; execute: number }>();
			const from = Date.parse('2026-12-30T00:00:00Z');
			for (let index = 0; index < 5 * 1440; index += 1) {
				const minute = new Date(from + index * 60_000);
				const day = tradingDayOf(minute, zone.name) as string;
				const inside = [-1, 0, 1].filter((shift) =>
					isInTradingDay(minute, addTradingDays(day, shift), zone.name),
				);
				expect(inside).toEqual([0]);
				const known = counts.get(day) ?? { all: 0, pre: 0, execute: 0 };
				const execute = inExecuteTime(minute.toISOString(), zone.name);
				if (execute) expect(zoneOf(minute, zone.name)).toBe('PostZone');
				counts.set(day, {
					all: known.all + 1,
					pre: known.pre + (zoneOf(minute, zone.name) === 'PreZone' ? 1 : 0),
					execute: known.execute + (execute ? 1 : 0),
				});
			}
			for (const day of ['2027-01-01', '2027-01-02'])
				expect(counts.get(day)).toEqual({ all: 1440, pre: 480, execute: 601 });
		},
	);
});

describe('execute time across midnight', () => {
	it.each([
		// [zone, first minute, last minute]
		['Zone 0', '19:00', '05:00'],
		['Zone 0.5', '22:00', '08:00'],
		['Zone 3.5', '16:00', '02:00'],
	])('%s: %s-%s inclusive, through midnight', (zone, first, last) => {
		const minuteBefore = (clock: string) =>
			new Date(Date.parse(at(`2026-12-23 ${clock}`)) - 60_000).toISOString().slice(11, 16);
		const minuteAfter = (clock: string) =>
			new Date(Date.parse(at(`2026-12-23 ${clock}`)) + 60_000).toISOString().slice(11, 16);
		for (const clock of [first, '23:59', '00:00', last])
			expect(inExecuteTime(`2026-12-23 ${clock}`, zone), clock).toBe(true);
		for (const clock of [minuteBefore(first), minuteAfter(last), '12:00'])
			expect(inExecuteTime(`2026-12-23 ${clock}`, zone), clock).toBe(false);
	});

	it('names the three phases of a zone that crosses midnight', () => {
		expect(zonePhasesOf('Zone 3.5')).toEqual({
			prezone: '08:00-15:59',
			postzone: '16:00-07:59',
			execute: '16:00-02:00',
			extra: '02:01-07:59',
		});
		expect(zonePhasesOf('Zone 0')).toEqual({
			prezone: '11:00-18:59',
			postzone: '19:00-10:59',
			execute: '19:00-05:00',
			extra: '05:01-10:59',
		});
	});

	it('names Zones 0 and 0.5 by the date the day ends, like Zone 1', () => {
		for (const zone of ['Zone 0', 'Zone 0.5', 'Zone 1', 'Zone 1.5', 'Zone 2'])
			expect(labelOf(D, zone), zone).toBe('22-23 Dec');
		for (const zone of ['Zone 2.5', 'Zone 3', 'Zone 3.5'])
			expect(labelOf(D, zone), zone).toBe('23 Dec');
	});
});
