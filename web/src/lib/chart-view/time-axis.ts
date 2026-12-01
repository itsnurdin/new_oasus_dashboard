import type { UTCTimestamp } from 'lightweight-charts';
import { labelOf, tradingDayOf } from '@/lib/trading-day';

/**
 * Time maths of the Chart page. Every instant is the stored clock read as UTC ("clock-as-UTC",
 * "fake-UTC"): the clock values of sst, pipeline and candles are ET and are never converted (D19),
 * so a trading day starts at 17:00 of the clock and the arithmetic needs no zone or DST rule.
 * lightweight-charts formats a UTCTimestamp in UTC, so the axis shows the ET clock as stored.
 */
export const MINUTE_MS = 60_000;
const MINUTE_S = 60;
/** A trading day starts at 17:00 of the clock. */
const DAY_START_OFFSET_S = 17 * 60 * MINUTE_S;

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

/** Open of the `tfMinutes` bar that holds `time`; bars align to the 17:00 trading-day start (as the API buckets). */
export function bucketChartTime(time: number, tfMinutes: number): UTCTimestamp {
	const size = tfMinutes * MINUTE_S;
	return (time - mod(time - DAY_START_OFFSET_S, size)) as UTCTimestamp;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Crosshair label of a chart time: `YYYY-MM-DD HH:MM ET · 7-8 Sep` (chart time = fake-UTC seconds). */
export function chartTimeLabel(time: number): string {
	const date = new Date(time * 1000);
	const stamp = `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
	return `${stamp} ET · ${labelOf(tradingDayOf(date))}`;
}
