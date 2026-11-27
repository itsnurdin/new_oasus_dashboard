/**
 * The only module that does trading-day maths. The clock values of sst and pipeline data are used
 * AS-IS and labelled "ET" (New York time, D19); nothing is converted and no local clock is ever
 * consulted. Internally the stored wall clock is carried in a `Date` and read with the UTC getters,
 * which is only a calendar container: the "Z" is not a claim that the values are UTC (that claim
 * of F-080/D16 is UNVERIFIED on the VM and conflicts with the data, see docs/DECISIONS.md D19).
 *
 * - Trading day D (ISO date "YYYY-MM-DD") covers the half-open clock window [D-1 17:00, D 17:00).
 * - It is named "D-1 to D", e.g. D = 2026-09-08 is "7-8 Sep".
 * - PreZone = 17:00-00:59 ET, PostZone = 01:00-16:59 ET.
 */
export type TradingDay = string;
export type DayZone = 'PreZone' | 'PostZone';
export type Instant = Date | string | number;

export interface TradingWindow {
	readonly start: Date;
	readonly end: Date;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** 17:00Z + 7 h = 00:00Z of the next calendar day, so a +7 h shift maps a window onto D. */
const ROLL_OFFSET_MS = 7 * HOUR_MS;
const ROLL_HOUR_UTC = 17;
const POSTZONE_START_HOUR_UTC = 1;
const TRADING_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec',
] as const;

function toDate(value: Instant): Date {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) throw new RangeError(`Not a valid instant: ${String(value)}`);
	return date;
}

function pad2(value: number): string {
	return String(value).padStart(2, '0');
}

function isoDateOf(date: Date): TradingDay {
	return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function isTradingDay(value: unknown): value is TradingDay {
	if (typeof value !== 'string') return false;
	const match = TRADING_DAY_PATTERN.exec(value);
	if (!match) return false;
	const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
	return isoDateOf(date) === value;
}

function parseTradingDay(day: TradingDay): Date {
	if (!isTradingDay(day)) throw new RangeError(`Not a trading day (YYYY-MM-DD): ${day}`);
	const [year, month, date] = day.split('-').map(Number);
	return new Date(Date.UTC(year, month - 1, date));
}

/** Calendar shift of an ISO trading day by whole days (negative = earlier). */
export function addTradingDays(day: TradingDay, days: number): TradingDay {
	return isoDateOf(new Date(parseTradingDay(day).getTime() + days * DAY_MS));
}

/** Trading day D that contains the clock value: ts in [D-1 17:00, D 17:00). */
export function tradingDayOf(value: Instant): TradingDay {
	return isoDateOf(new Date(toDate(value).getTime() + ROLL_OFFSET_MS));
}

/** Half-open clock window [start, end) of trading day D (the Date carries the ET clock, see header). */
export function windowOf(day: TradingDay): TradingWindow {
	const midnight = parseTradingDay(day).getTime();
	const end = new Date(midnight + ROLL_HOUR_UTC * HOUR_MS);
	return { start: new Date(end.getTime() - DAY_MS), end };
}

/** "D-1 to D" label: "7-8 Sep", or "31 Aug-1 Sep" across a month boundary. */
export function labelOf(day: TradingDay): string {
	const end = parseTradingDay(day);
	const start = new Date(end.getTime() - DAY_MS);
	const startMonth = MONTHS[start.getUTCMonth()];
	const endMonth = MONTHS[end.getUTCMonth()];
	if (startMonth === endMonth) return `${start.getUTCDate()}-${end.getUTCDate()} ${endMonth}`;
	return `${start.getUTCDate()} ${startMonth}-${end.getUTCDate()} ${endMonth}`;
}

/** PreZone 17:00-00:59 ET, PostZone 01:00-16:59 ET. */
export function zoneOf(value: Instant): DayZone {
	const hour = toDate(value).getUTCHours();
	return hour >= ROLL_HOUR_UTC || hour < POSTZONE_START_HOUR_UTC ? 'PreZone' : 'PostZone';
}

/** True when the instant lies inside trading day D. */
export function isInTradingDay(value: Instant, day: TradingDay): boolean {
	const time = toDate(value).getTime();
	const { start, end } = windowOf(day);
	return time >= start.getTime() && time < end.getTime();
}

/** "HH:MM" of the stored clock (ET, as-is). */
export function formatEtTime(value: Instant): string {
	const date = toDate(value);
	return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

/** "YYYY-MM-DD HH:MM ET" of the stored clock (as-is, no conversion). */
export function formatEtDateTime(value: Instant): string {
	const date = toDate(value);
	return `${isoDateOf(date)} ${formatEtTime(date)} ET`;
}

/** "7-8 Sep (2026-09-08)": label plus the ISO trading day, for pickers and row context. */
export function describeTradingDay(day: TradingDay): string {
	return `${labelOf(day)} (${day})`;
}
