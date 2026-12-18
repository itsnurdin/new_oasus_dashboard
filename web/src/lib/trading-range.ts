import { addTradingDays, labelOf, type TradingDay } from '@/lib/trading-day';

/**
 * Pure maths of the page-head trading-day range (inclusive start..end, ISO trading days). The URL
 * holds `start` and `end`; Prev / Next shift by the range length and stop at the data bounds.
 */
export interface TradingRange {
	readonly start: TradingDay;
	readonly end: TradingDay;
}

export interface TradingBounds {
	readonly min: TradingDay;
	readonly max: TradingDay;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (day: TradingDay) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

export function rangeLength(range: TradingRange): number {
	return dayNumber(range.end) - dayNumber(range.start) + 1;
}

export function daysInRange(range: TradingRange): TradingDay[] {
	return Array.from({ length: rangeLength(range) }, (_, index) =>
		addTradingDays(range.start, index),
	);
}

/** "7-8 Sep" for one day, "7-8 Sep -> 14-15 Sep" for a range. */
export function rangeLabel(range: TradingRange): string {
	return range.start === range.end
		? labelOf(range.end)
		: `${labelOf(range.start)} -> ${labelOf(range.end)}`;
}

/** Swaps an inverted range, then clamps both ends into the bounds. */
export function normalizeRange(range: TradingRange, bounds: TradingBounds): TradingRange {
	const [low, high] =
		range.start <= range.end ? [range.start, range.end] : [range.end, range.start];
	const clamp = (day: TradingDay) =>
		day < bounds.min ? bounds.min : day > bounds.max ? bounds.max : day;
	return { start: clamp(low), end: clamp(high) };
}

export function canShift(range: TradingRange, direction: -1 | 1, bounds: TradingBounds): boolean {
	return direction < 0 ? range.start > bounds.min : range.end < bounds.max;
}

/** Shifts by the range length; at an edge the window slides back inside instead of shrinking. */
export function shiftRange(
	range: TradingRange,
	direction: -1 | 1,
	bounds: TradingBounds,
): TradingRange {
	if (!canShift(range, direction, bounds)) return range;
	const length = rangeLength(range);
	const shifted = {
		start: addTradingDays(range.start, direction * length),
		end: addTradingDays(range.end, direction * length),
	};
	if (shifted.start < bounds.min) {
		return normalizeRange(
			{ start: bounds.min, end: addTradingDays(bounds.min, length - 1) },
			bounds,
		);
	}
	if (shifted.end > bounds.max) {
		return normalizeRange(
			{ start: addTradingDays(bounds.max, -(length - 1)), end: bounds.max },
			bounds,
		);
	}
	return shifted;
}

/** "Full Month": the calendar month of the range end, limited to the data bounds. */
export function fullRange(range: TradingRange, bounds: TradingBounds): TradingRange {
	const month = range.end.slice(0, 7);
	const first = `${month}-01`;
	const last = addTradingDays(`${addMonth(month)}-01`, -1);
	return normalizeRange({ start: first, end: last }, bounds);
}

function addMonth(month: string): string {
	const [year, value] = month.split('-').map(Number);
	return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, '0')}`;
}

/** Calendar days a page loads before / after the trading days of its range (`calendarSpanOf`). */
export const SPAN_DAYS_BEFORE = 2;
export const SPAN_DAYS_AFTER = 1;

/**
 * Calendar dates (inclusive) to fetch for a trading-day range. The clock rows of the range lie in
 * [start-1 17:00, end 17:00) (a superset of the Zone 2 window [start-1 23:00, end 17:00)); one extra calendar day on each side makes every touching MC complete
 * (its first row and its MCEND row after midnight), so ownership and the "running" state are right.
 * `rowsInRange` trims the surplus.
 */
export function calendarSpanOf(range: TradingRange): { from: TradingDay; to: TradingDay } {
	return {
		from: addTradingDays(range.start, -SPAN_DAYS_BEFORE),
		to: addTradingDays(range.end, SPAN_DAYS_AFTER),
	};
}
