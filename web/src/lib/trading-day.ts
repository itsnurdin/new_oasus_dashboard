/**
 * The only module that does trading-day maths. The clock values of sst and pipeline data are used
 * AS-IS and labelled "ET" (New York time, D19); nothing is converted and no local clock is ever
 * consulted. Internally the stored wall clock is carried in a `Date` and read with the UTC getters,
 * which is only a calendar container: the "Z" is not a claim that the values are UTC (that claim
 * of F-080/D16 is UNVERIFIED on the VM and conflicts with the data, see docs/DECISIONS.md D19).
 *
 * Zones (D-56, D-62, `ZONE_TABLE`, the only table of zone clocks, keyed by the stored zone name). Every zone is Zone 1 moved by
 * whole hours and its day is 24 h long, so each minute lies in exactly one trading day per zone and there is no dead window:
 *
 * | zone     | hours | day start | Prezone     | Postzone, real execute | Postzone, extra time | day end (exclusive) |
 * |----------|-------|-----------|-------------|------------------------|----------------------|---------------------|
 * | Zone 0   | -6    | 11:00 D-1 | 11:00-18:59 | 19:00-05:00            | 05:01-10:59          | 11:00 D             |
 * | Zone 0.5 | -3    | 14:00 D-1 | 14:00-21:59 | 22:00-08:00            | 08:01-13:59          | 14:00 D             |
 * | Zone 1   | 0     | 17:00 D-1 | 17:00-00:59 | 01:00-11:00            | 11:01-16:59          | 17:00 D             |
 * | Zone 1.5 | +3    | 20:00 D-1 | 20:00-03:59 | 04:00-14:00            | 14:01-19:59          | 20:00 D             |
 * | Zone 2   | +6    | 23:00 D-1 | 23:00-06:59 | 07:00-17:00            | 17:01-22:59          | 23:00 D             |
 * | Zone 2.5 | +9    | 02:00 D   | 02:00-09:59 | 10:00-20:00            | 20:01-01:59          | 02:00 D+1           |
 * | Zone 3   | +12   | 05:00 D   | 05:00-12:59 | 13:00-23:00            | 23:01-04:59          | 05:00 D+1           |
 * | Zone 3.5 | +15   | 08:00 D   | 08:00-15:59 | 16:00-02:00            | 02:01-07:59          | 08:00 D+1           |
 *
 * - Zone 1 is the default on every path: each helper takes an optional zone name and behaves as before without it.
 * - The day is named by its calendar dates: "7-8 Sep" for D = 2026-09-08 in a zone that starts on D-1 (Zones 0 to 2),
 *   "8 Sep" in Zones 2.5, 3 and 3.5 (they start on D).
 * - A zone name the table does not hold is UNCONFIGURED (`ZoneSpec.configured === false`): it has no window, no trading day
 *   and no Prezone / Postzone, and never borrows those of another zone.
 */
export type TradingDay = string;
export type DayZone = 'PreZone' | 'PostZone';
export type Instant = Date | string | number;

export interface TradingWindow {
	readonly start: Date;
	readonly end: Date;
}

/** The exact names stored in `sst.zone` (data, D10): no trimming, no case folding. */
export type ZoneName = string;

/** Fields every zone spec carries, configured or not. */
interface ZoneSpecBase {
	readonly name: ZoneName;
	/** True: the records are joined to the Single Story MC rows for the owner day (D44). */
	readonly ownerDayJoin: boolean;
	/** True: the live engine serves this zone (live strip and polling). */
	readonly liveServed: boolean;
	/** True: the trade connector (MT5 orders) trades this zone. Only a traded zone ever shows or joins MT5 orders. */
	readonly ordersTraded: boolean;
}

/** A zone whose clock windows are in the registry. */
export interface ConfiguredZoneSpec extends ZoneSpecBase {
	readonly configured: true;
	/** Hours the zone lies after Zone 1. */
	readonly offsetHours: number;
	/** First hour of a trading day: 17 (D-1) for Zone 1, moved by the offset of the zone. */
	readonly dayStartHour: number;
	/** Calendar date of the day start relative to D: -1 = the evening before, 0 = D itself. */
	readonly startDateShift: -1 | 0;
	/** First hour of the Postzone, which is also the end of the Prezone. */
	readonly postStartHour: number;
	/** The hour that ends the trading day (exclusive), `startDateShift + 1` calendar days after D. */
	readonly dayEndHour: number;
	/** Real execute time, "HH:MM" of the first and the last minute (both inclusive). */
	readonly executeFrom: string;
	readonly executeTo: string;
}

/**
 * A zone name the registry does not know (a zone the table does not hold, or a hand-typed name). It has NO window:
 * never Zone 1's. Pages show the "window not configured" notice and rely on the data only (no owner-day join, no live
 * strip, no orders).
 */
export interface UnconfiguredZoneSpec extends ZoneSpecBase {
	readonly configured: false;
	readonly ownerDayJoin: false;
	readonly liveServed: false;
	readonly ordersTraded: false;
}

export type ZoneSpec = ConfiguredZoneSpec | UnconfiguredZoneSpec;

export const DEFAULT_ZONE_NAME: ZoneName = 'Zone 1';

type ZoneSwitches = Pick<ZoneSpecBase, 'ownerDayJoin' | 'liveServed' | 'ordersTraded'>;

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Hour of the day, also for a sum before midnight or past it. */
const hourOfDay = (hours: number): number => (hours + 24) % 24;

/** Zone 1 moved by `offsetHours`: every clock of a zone follows from this one number (D-56). */
function shiftedZone(name: ZoneName, offsetHours: number, on: ZoneSwitches): ConfiguredZoneSpec {
	// Unwrapped on purpose: a start past midnight means the day starts on D, not the evening before.
	const start = 17 + offsetHours;
	const postStartHour = hourOfDay(1 + offsetHours);
	return Object.freeze({
		name,
		configured: true,
		offsetHours,
		dayStartHour: hourOfDay(start),
		startDateShift: start < 24 ? -1 : 0,
		postStartHour,
		dayEndHour: hourOfDay(start),
		executeFrom: `${pad2(postStartHour)}:00`,
		executeTo: `${pad2(hourOfDay(11 + offsetHours))}:00`,
		...on,
	} as const);
}

/** Served live like Zone 1; the orders stay shadow only, so no MT5 order is shown or joined (D-56, D-62). */
const SHADOW_ONLY: ZoneSwitches = { ownerDayJoin: true, liveServed: true, ordersTraded: false };

/**
 * The ONE table of zone clocks, in clock order. Adding a zone is one entry here; nothing else lists zone names. A zone
 * absent from this table is "not configured" (`zoneSpecOf(name).configured === false`).
 */
const ZONE_TABLE: readonly ConfiguredZoneSpec[] = [
	shiftedZone('Zone 0', -6, SHADOW_ONLY),
	shiftedZone('Zone 0.5', -3, SHADOW_ONLY),
	shiftedZone('Zone 1', 0, { ownerDayJoin: true, liveServed: true, ordersTraded: true }),
	shiftedZone('Zone 1.5', 3, SHADOW_ONLY),
	// The orders are traded by the demo executor (D72, D-55: ledger chart id `<chart>@z2`).
	shiftedZone('Zone 2', 6, { ownerDayJoin: true, liveServed: true, ordersTraded: true }),
	shiftedZone('Zone 2.5', 9, SHADOW_ONLY),
	shiftedZone('Zone 3', 12, SHADOW_ONLY),
	shiftedZone('Zone 3.5', 15, SHADOW_ONLY),
];

const ZONE_BY_NAME: ReadonlyMap<string, ConfiguredZoneSpec> = new Map(
	ZONE_TABLE.map((spec) => [spec.name, spec]),
);

const ZONE_1 = ZONE_BY_NAME.get(DEFAULT_ZONE_NAME) as ConfiguredZoneSpec;

export const ZONE_RANGES: Readonly<Record<ZoneName, ConfiguredZoneSpec>> = Object.freeze(
	Object.fromEntries(ZONE_TABLE.map((spec) => [spec.name, spec])),
);

/** True for a zone name of the registry (exact match); never true for a name the registry does not hold. */
export function isKnownZone(zone: string | null | undefined): zone is ZoneName {
	return typeof zone === 'string' && ZONE_BY_NAME.has(zone);
}

/** True for the default zone name; a missing or empty name counts as the default (the URL carries none). */
export function isDefaultZone(zone: string | null | undefined): boolean {
	return zone === undefined || zone === null || zone === '' || zone === DEFAULT_ZONE_NAME;
}

/**
 * The zone to put on a request or into a query key: undefined for the default (Zone 1 / none), so Zone 1 requests and keys
 * stay exactly as they were; any other zone verbatim.
 */
export function nonDefaultZone(zone: string | null | undefined): string | undefined {
	return isDefaultZone(zone) ? undefined : (zone as string);
}

const unconfiguredCache = new Map<string, UnconfiguredZoneSpec>();

/**
 * The spec of a zone name. A missing name (or the empty one) is Zone 1, the default on every path. A name the registry
 * does not know is an UNCONFIGURED spec (`configured: false`): it never borrows the windows of Zone 1.
 */
export function zoneSpecOf(zone?: string | null): ZoneSpec {
	if (isDefaultZone(zone)) return ZONE_1;
	const name = zone as string;
	const known = ZONE_BY_NAME.get(name);
	if (known) return known;
	let spec = unconfiguredCache.get(name);
	if (!spec) {
		spec = Object.freeze({
			name,
			configured: false,
			ownerDayJoin: false,
			liveServed: false,
			ordersTraded: false,
		} as const);
		unconfiguredCache.set(name, spec);
	}
	return spec;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Hours from the Zone 1 day start (17:00) to midnight: +7 h minus the zone offset maps a window onto D. */
const ROLL_HOURS = 7;
/** Hours from the day start to the Postzone, the same in every zone. */
const PREZONE_HOURS = 8;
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

/**
 * Trading day D that contains the clock value (default Zone 1: ts in [D-1 17:00, D 17:00)): the date of
 * `ts + 7 h - zone offset`. An UNCONFIGURED zone has no trading day: null.
 */
export function tradingDayOf(value: Instant, zone?: null): TradingDay;
export function tradingDayOf(value: Instant, zone: string | null | undefined): TradingDay | null;
export function tradingDayOf(value: Instant, zone?: string | null): TradingDay | null {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	const roll = (ROLL_HOURS - spec.offsetHours) * HOUR_MS;
	return isoDateOf(new Date(toDate(value).getTime() + roll));
}

/**
 * Half-open 24 h clock window [start, end) of trading day D in a zone (default Zone 1: [D-1 17:00, D 17:00); Zone 2:
 * [D-1 23:00, D 23:00); Zone 3.5: [D 08:00, D+1 08:00)). The Date carries the ET clock, see header. An UNCONFIGURED zone has
 * no window: null.
 */
export function windowOf(day: TradingDay, zone?: null): TradingWindow;
export function windowOf(day: TradingDay, zone: string | null | undefined): TradingWindow | null;
export function windowOf(day: TradingDay, zone?: string | null): TradingWindow | null {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	const midnight = parseTradingDay(day).getTime();
	const start = midnight + spec.startDateShift * DAY_MS + spec.dayStartHour * HOUR_MS;
	return { start: new Date(start), end: new Date(start + DAY_MS) };
}

const clockTextOf = (date: Date): string =>
	`${isoDateOf(date)} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;

/** The clock that ends trading day D (exclusive), "YYYY-MM-DD HH:MM:SS"; null for an unconfigured zone. */
export function dayEndClockOf(day: TradingDay, zone?: string | null): string | null {
	const window = windowOf(day, zone);
	return window && `${clockTextOf(window.end)}:00`;
}

/** The last minute of trading day D, "YYYY-MM-DD HH:MM" (Zone 1 16:59 D, Zone 3 04:59 D+1); null for an unconfigured zone. */
export function dayLastMinuteOf(day: TradingDay, zone?: string | null): string | null {
	const window = windowOf(day, zone);
	return window && clockTextOf(new Date(window.end.getTime() - 60_000));
}

/**
 * Name of a trading day: "7-8 Sep", or "31 Aug-1 Sep" across a month boundary, for a zone whose day starts the evening
 * before (Zones 0 to 2); "8 Sep" for a zone that starts on D (Zones 2.5, 3, 3.5). An unconfigured zone has no known start, so its day keeps the ISO text.
 */
export function labelOf(day: TradingDay, zone?: string | null): string {
	const end = parseTradingDay(day);
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return day;
	const endMonth = MONTHS[end.getUTCMonth()];
	if (spec.startDateShift === 0) return `${end.getUTCDate()} ${endMonth}`;
	const start = new Date(end.getTime() - DAY_MS);
	const startMonth = MONTHS[start.getUTCMonth()];
	if (startMonth === endMonth) return `${start.getUTCDate()}-${end.getUTCDate()} ${endMonth}`;
	return `${start.getUTCDate()} ${startMonth}-${end.getUTCDate()} ${endMonth}`;
}

/** Name of the trading day of a clock value ("7-8 Sep"); null for an unconfigured zone. */
export function dayNameOf(value: Instant, zone?: string | null): string | null {
	const day = tradingDayOf(value, zone);
	return day === null ? null : labelOf(day, zone);
}

/**
 * Prezone / Postzone of a clock value: the first 8 h of the zone's day are the Prezone, the rest is the Postzone (real
 * execute and extra time). Never null for a configured zone; an unconfigured zone has no split: null.
 */
export function zoneOf(value: Instant, zone?: null): DayZone;
export function zoneOf(value: Instant, zone: string | null | undefined): DayZone | null;
export function zoneOf(value: Instant, zone?: string | null): DayZone | null {
	const hour = toDate(value).getUTCHours();
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	return (hour - spec.dayStartHour + 24) % 24 < PREZONE_HOURS ? 'PreZone' : 'PostZone';
}

/**
 * True when the instant lies inside trading day D of the zone (default Zone 1). False for an unconfigured zone: it has no
 * window, so a page must not filter by this for such a zone (it shows the data as served).
 */
export function isInTradingDay(value: Instant, day: TradingDay, zone?: string | null): boolean {
	const time = toDate(value).getTime();
	const window = windowOf(day, zone);
	if (!window) return false;
	return time >= window.start.getTime() && time < window.end.getTime();
}

const MINUTE_CLOCK = /^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})/;

/**
 * True when a clock text ("YYYY-MM-DD HH:MM[:SS]", ET) lies in the real execute time of the zone, both ends inclusive to the
 * minute (Zone 1 01:00-11:00; Zone 3.5 16:00-02:00, through midnight). False for text that does not parse and for an unconfigured zone: it has no execute time.
 */
export function inExecuteTime(clock: string, zone?: string | null): boolean {
	const minute = MINUTE_CLOCK.exec(clock)?.[1];
	const spec = zoneSpecOf(zone);
	if (minute === undefined || !spec.configured) return false;
	const { executeFrom, executeTo } = spec;
	return executeFrom <= executeTo
		? minute >= executeFrom && minute <= executeTo
		: minute >= executeFrom || minute <= executeTo;
}

const pad2Hour = (hour: number): string => `${pad2(hour)}:00`;
const pad2Last = (hour: number): string => `${pad2((hour + 23) % 24)}:59`;

/** Visible notice text of an unconfigured zone (the window is not in the registry; the page relies on the data only). */
export const ZONE_NOT_CONFIGURED_TEXT = 'window for this zone is not configured';

/**
 * Heading text of the day boundaries. Zone 1 keeps the text of every Zone 1 page ("trading day starts 17:00 ET");
 * another zone names its window ("Zone 2 window 23:00 -> 07:00 -> 23:00 ET": day start, Postzone start, day end); an
 * unconfigured zone says so.
 */
export function zoneWindowText(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return `${spec.name}: ${ZONE_NOT_CONFIGURED_TEXT}`;
	if (spec.name === DEFAULT_ZONE_NAME)
		return `trading day starts ${pad2Hour(spec.dayStartHour)} ET`;
	return `${spec.name} window ${pad2Hour(spec.dayStartHour)} -> ${pad2Hour(spec.postStartHour)} -> ${pad2Hour(spec.dayEndHour)} ET`;
}

/** Clock ranges of the phases of a zone, "HH:MM-HH:MM" (ET, both ends inclusive). */
export interface ZonePhases {
	readonly prezone: string;
	/** Real execute time and extra time together: both are stored as Postzone. */
	readonly postzone: string;
	readonly execute: string;
	readonly extra: string;
}

/** The phases of a zone (default Zone 1); null for an unconfigured zone. */
export function zonePhasesOf(zone?: string | null): ZonePhases | null {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	const last = pad2Last(spec.dayEndHour);
	return {
		prezone: `${pad2Hour(spec.dayStartHour)}-${pad2Last(spec.postStartHour)}`,
		postzone: `${pad2Hour(spec.postStartHour)}-${last}`,
		execute: `${spec.executeFrom}-${spec.executeTo}`,
		extra: `${spec.executeTo.slice(0, 2)}:01-${last}`,
	};
}

/**
 * The phases as one text: "Prezone 17:00-00:59, Postzone 01:00-16:59 (real execute 01:00-11:00, extra time 11:01-16:59)";
 * the not-configured text for an unknown zone.
 */
export function zoneRangesText(zone?: string | null): string {
	const phases = zonePhasesOf(zone);
	if (phases === null) return ZONE_NOT_CONFIGURED_TEXT;
	return `Prezone ${phases.prezone}, Postzone ${phases.postzone} (real execute ${phases.execute}, extra time ${phases.extra})`;
}

/** Clock that starts and ends a trading day of the zone, "17:00 ET"; "day end" for an unconfigured zone (no hour is known). */
export function dayCutText(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	return spec.configured ? `${pad2Hour(spec.dayEndHour)} ET` : 'day end';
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

/** "7-8 Sep (2026-09-08)": the name plus the ISO trading day, for pickers and row context. */
export function describeTradingDay(day: TradingDay, zone?: string | null): string {
	const label = labelOf(day, zone);
	return label === day ? day : `${label} (${day})`;
}
