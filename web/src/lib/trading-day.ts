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
 *
 * Zones (`ZONE_TABLE`, the only table of zone boundaries, keyed by the stored zone name). Zone 1 is the default on every
 * path: `zoneOf`, `windowOf` and `isInTradingDay` take an optional zone name and behave as before without it. A zone name
 * the table does not hold is UNCONFIGURED (`ZoneSpec.configured === false`): it has no window and never borrows Zone 1's.
 * - Zone 1: day starts 17:00, PreZone 17:00-00:59, PostZone 01:00-16:59, day ends 17:00.
 * - Zone 2: day starts 23:00 (D-1), PreZone 23:00-06:59, PostZone 07:00-16:59, day ends 17:00 (D). The hours
 *   17:00-22:59 are a dead window: no Zone 2 row lies there, `zoneOf` returns null for them.
 * - The trading-day NAME is shared: (D-1 23:00) + 7 h is D 06:00, so `tradingDayOf`, `labelOf` and
 *   `addTradingDays` do not take a zone.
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
	/** True: the trade connector (MT5 orders) trades this zone (Zone 1 and Zone 2). Only a traded zone ever shows or joins MT5 orders. */
	readonly ordersTraded: boolean;
}

/** A zone whose clock windows are in the registry. */
export interface ConfiguredZoneSpec extends ZoneSpecBase {
	readonly configured: true;
	/** First hour of a trading day (D-1): 17 for Zone 1, 23 for Zone 2. */
	readonly dayStartHour: number;
	/** First hour of the PostZone, which is also the end of the PreZone (the PreZone wraps over midnight). */
	readonly postStartHour: number;
	/** The hour that ends the trading day (D): exclusive, 17 for both zones (fixed-clock rules do not move). */
	readonly dayEndHour: number;
}

/**
 * A zone name the registry does not know (Zone 3..8 until they are configured, or a hand-typed name). It has NO window:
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

/**
 * The ONE table of zone clocks. Adding a zone (Zone 3..8) is one entry here; nothing else lists zone names. A zone absent
 * from this table is "not configured" (`zoneSpecOf(name).configured === false`).
 */
const ZONE_TABLE: readonly ConfiguredZoneSpec[] = [
	{
		name: 'Zone 1',
		configured: true,
		dayStartHour: 17,
		postStartHour: 1,
		dayEndHour: 17,
		ownerDayJoin: true,
		liveServed: true,
		ordersTraded: true,
	},
	{
		name: 'Zone 2',
		configured: true,
		dayStartHour: 23,
		postStartHour: 7,
		dayEndHour: 17,
		// Its pipeline rows are served (`oasus.pipeline_v1_row_zone`); the live engine is dark. Its orders are traded by the
		// demo executor (D72, plan D-55): same six charts, ledger chart id `<chart>@z2`, served with `zone = 'Zone 2'`.
		ownerDayJoin: true,
		liveServed: false,
		ordersTraded: true,
	},
].map((entry) => Object.freeze(entry) as ConfiguredZoneSpec);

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
/** 17:00Z + 7 h = 00:00Z of the next calendar day, so a +7 h shift maps a window onto D. */
const ROLL_OFFSET_MS = 7 * HOUR_MS;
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

/**
 * Half-open clock window [start, end) of trading day D in a zone (default Zone 1: [D-1 17:00, D 17:00); Zone 2:
 * [D-1 23:00, D 17:00)). The Date carries the ET clock, see header. An UNCONFIGURED zone has no window: null.
 */
export function windowOf(day: TradingDay, zone?: null): TradingWindow;
export function windowOf(day: TradingDay, zone: string | null | undefined): TradingWindow | null;
export function windowOf(day: TradingDay, zone?: string | null): TradingWindow | null {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	const midnight = parseTradingDay(day).getTime();
	const end = new Date(midnight + spec.dayEndHour * HOUR_MS);
	const start = new Date(midnight - DAY_MS + spec.dayStartHour * HOUR_MS);
	return { start, end };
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

/**
 * Zone 1 (default): PreZone 17:00-00:59 ET, PostZone 01:00-16:59 ET, never null.
 * With a zone name: Zone 2 is PreZone 23:00-06:59, PostZone 07:00-16:59 and null for the dead window 17:00-22:59.
 * An unconfigured zone has no windows: null (never the Zone 1 split).
 */
export function zoneOf(value: Instant): DayZone;
export function zoneOf(value: Instant, zone: string | null | undefined): DayZone | null;
export function zoneOf(value: Instant, zone?: string | null): DayZone | null {
	const hour = toDate(value).getUTCHours();
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return null;
	const { dayStartHour, postStartHour, dayEndHour } = spec;
	if (hour >= dayStartHour || hour < postStartHour) return 'PreZone';
	return hour < dayEndHour ? 'PostZone' : null;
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

const pad2Hour = (hour: number): string => `${pad2(hour)}:00`;
const pad2Last = (hour: number): string => `${pad2((hour + 23) % 24)}:59`;

/** Visible notice text of an unconfigured zone (the window is not in the registry; the page relies on the data only). */
export const ZONE_NOT_CONFIGURED_TEXT = 'window for this zone is not configured';

/**
 * Heading text of the day boundaries. Zone 1 keeps the text of every Zone 1 page ("trading day starts 17:00 ET");
 * Zone 2 names its window ("Zone 2 window 23:00 -> 07:00 -> 17:00 ET"); an unconfigured zone says so.
 */
export function zoneWindowText(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return `${spec.name}: ${ZONE_NOT_CONFIGURED_TEXT}`;
	if (spec.name === DEFAULT_ZONE_NAME)
		return `trading day starts ${pad2Hour(spec.dayStartHour)} ET`;
	return `${spec.name} window ${pad2Hour(spec.dayStartHour)} -> ${pad2Hour(spec.postStartHour)} -> ${pad2Hour(spec.dayEndHour)} ET`;
}

/** "Prezone 23:00-06:59, Postzone 07:00-16:59" of a zone (clock values as stored, ET); the not-configured text for an unknown zone. */
export function zoneRangesText(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return ZONE_NOT_CONFIGURED_TEXT;
	const pre = `${pad2Hour(spec.dayStartHour)}-${pad2Last(spec.postStartHour)}`;
	const post = `${pad2Hour(spec.postStartHour)}-${pad2Last(spec.dayEndHour)}`;
	return `Prezone ${pre}, Postzone ${post}`;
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
