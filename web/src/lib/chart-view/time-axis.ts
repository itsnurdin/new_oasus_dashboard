import type { UTCTimestamp } from 'lightweight-charts';
import { dayNameOf, zoneSpecOf } from '@/lib/trading-day';

/**
 * Time maths of the Chart page. Every instant is the stored clock read as UTC ("clock-as-UTC",
 * "fake-UTC"): the clock values of sst, pipeline and candles are ET and are never converted (D19),
 * so a trading day starts at the zone's hour of the clock (17:00 for Zone 1) and the arithmetic needs no zone or DST rule.
 * lightweight-charts formats a UTCTimestamp in UTC, so the axis shows the ET clock as stored.
 */
export const MINUTE_MS = 60_000;
const MINUTE_S = 60;
const HOUR_S = 60 * MINUTE_S;

const CLOCK = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;

/** Stored clock text ("YYYY-MM-DD HH:MM[:SS]", ISO accepted) as clock-as-UTC ms; null when it does not parse. */
export function clockMs(text: string | null | undefined): number | null {
	const match = CLOCK.exec((text ?? '').trim());
	if (!match) return null;
	const [, year, month, day, hour, minute, second] = match;
	const ms = Date.UTC(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hour),
		Number(minute),
		Number(second ?? 0),
	);
	return Number.isNaN(ms) ? null : ms;
}

/** The one ET clock -> chart time helper: stored ET clock text as fake-UTC seconds, null when it does not parse. */
export function toChartTime(text: string | null | undefined): UTCTimestamp | null {
	const ms = clockMs(text);
	return ms === null ? null : ((ms / 1000) as UTCTimestamp);
}

const mod = (value: number, size: number) => ((value % size) + size) % size;

/**
 * Open of the `tfMinutes` bar that holds `time`; bars align to the trading-day start of the zone (as the API buckets):
 * 17:00 for Zone 1 (the default), 23:00 for Zone 2, 05:00 for Zone 3. A zone without a configured window has no day start: bars align to
 * the clock midnight.
 */
export function bucketChartTime(
	time: number,
	tfMinutes: number,
	zone?: string | null,
): UTCTimestamp {
	const size = tfMinutes * MINUTE_S;
	const spec = zoneSpecOf(zone);
	const origin = spec.configured ? spec.dayStartHour * HOUR_S : 0;
	return (time - mod(time - origin, size)) as UTCTimestamp;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

/**
 * Crosshair label of a chart time: `YYYY-MM-DD HH:MM ET · 7-8 Sep` (chart time = fake-UTC seconds), the day named in the
 * zone (default Zone 1); an unconfigured zone has no trading day to name.
 */
export function chartTimeLabel(time: number, zone?: string | null): string {
	const date = new Date(time * 1000);
	const stamp = `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
	const day = dayNameOf(date, zone);
	return day === null ? `${stamp} ET` : `${stamp} ET · ${day}`;
}
