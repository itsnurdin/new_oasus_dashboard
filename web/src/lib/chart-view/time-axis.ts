import { labelOf, tradingDayOf } from '@/lib/trading-day';

/**
 * Time maths of the Chart page. Every instant is the stored clock read as UTC milliseconds
 * ("clock-as-UTC"): the clock values of sst and pipeline are ET and are never converted (D19), so
 * the arithmetic here is plain and a trading day starts at 17:00 of the clock.
 */
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** A trading day starts at 17:00 of the clock. */
export const DAY_START_OFFSET_MS = 17 * HOUR_MS;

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

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** Start (17:00 of the clock) of the trading day that holds `ms`. */
export function tradingDayStartMs(ms: number): number {
	return ms - mod(ms - DAY_START_OFFSET_MS, DAY_MS);
}

/** Tick ladder: the first step that leaves the minimum gap between two ticks wins. */
export const TICK_LADDER_MS: readonly number[] = [
	15 * MINUTE_MS,
	30 * MINUTE_MS,
	HOUR_MS,
	3 * HOUR_MS,
	6 * HOUR_MS,
	12 * HOUR_MS,
	DAY_MS,
	2 * DAY_MS,
	7 * DAY_MS,
];

export interface AxisTick {
	readonly ms: number;
	/** Day label ("7-8 Sep") at a trading-day start, "HH:MM" between. */
	readonly label: string;
	/** True at a trading-day start: a stronger gridline with the day label. */
	readonly major: boolean;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

/**
 * Ticks for the window [fromMs, toMs]: day-aligned (17:00), ascending, at least `minGapPx` apart.
 * `pxPerMs` is the horizontal scale. Empty for an empty window or a zero scale.
 */
export function timeTicks(
	fromMs: number,
	toMs: number,
	pxPerMs: number,
	minGapPx: number,
): AxisTick[] {
	if (!(toMs > fromMs) || !(pxPerMs > 0)) return [];
	const step =
		TICK_LADDER_MS.find((candidate) => candidate * pxPerMs >= minGapPx) ??
		TICK_LADDER_MS[TICK_LADDER_MS.length - 1];
	const first = Math.ceil((fromMs - DAY_START_OFFSET_MS) / step);
	const ticks: AxisTick[] = [];
	for (let k = first; ; k += 1) {
		const ms = DAY_START_OFFSET_MS + k * step;
		if (ms > toMs) break;
		const major = mod(ms - DAY_START_OFFSET_MS, DAY_MS) === 0;
		const date = new Date(ms);
		ticks.push({
			ms,
			major,
			label: major
				? labelOf(tradingDayOf(date))
				: `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`,
		});
	}
	return ticks;
}
