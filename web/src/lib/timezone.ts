import type { QuoteTimezone } from '@/routes';

/**
 * Time basis of the market data (decision D16, corrected 2026-11-27). The `time` text of a
 * `*_result` row is LOCAL wall-clock time of its table variant, with no offset on the wire:
 *
 * - `newyork`: base tables (`*_result`), New York local time, DST-aware (`America/New_York`).
 * - `mexico`: `*_result_utcmin6`, fixed UTC-6 all year.
 * - `rio`: `*_result_utcmin3`, fixed UTC-3 all year.
 *
 * This module turns that wall clock into the UTC instant. Trading-day and zone maths then use the
 * instant (lib/trading-day.ts, UTC only). The UI shows the wire text verbatim with its zone label
 * and the derived UTC as secondary text. This module serves the market-quote variants only. `sst` and pipeline clock values are labelled ET
 * (D19, conflict with F-080 UNVERIFIED) and never pass through here.
 */
export type SourceZone =
	| { readonly kind: 'iana'; readonly name: string; readonly iana: string }
	| { readonly kind: 'fixed'; readonly name: string; readonly offsetMinutes: number };

export const SOURCE_ZONES = {
	newyork: { kind: 'iana', name: 'New York', iana: 'America/New_York' },
	mexico: { kind: 'fixed', name: 'Mexico', offsetMinutes: -360 },
	rio: { kind: 'fixed', name: 'Rio', offsetMinutes: -180 },
} as const satisfies Record<QuoteTimezone, SourceZone>;

export type ZonedInstant = Date | string | number;

export interface ZonedView {
	/** Wire text verbatim (own zone) or the instant on the display zone's wall clock. */
	readonly local: string;
	/** "EST, UTC-5" for New York, "UTC-6" / "UTC-3" for the fixed zones. */
	readonly offset: string;
	/** "YYYY-MM-DD HH:MM:SS UTC": the same instant in UTC. */
	readonly utc: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WALL_CLOCK =
	/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(iana: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	const key = `${iana}|${JSON.stringify(options)}`;
	const cached = formatters.get(key);
	if (cached) return cached;
	const created = new Intl.DateTimeFormat('en-US', { timeZone: iana, ...options });
	formatters.set(key, created);
	return created;
}

function toDate(value: ZonedInstant): Date {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) throw new RangeError(`Not a valid instant: ${String(value)}`);
	return date;
}

function pad2(value: number): string {
	return String(value).padStart(2, '0');
}

function stampUtcFields(date: Date): string {
	return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
}

/** Offset (zone minus UTC) in ms of an IANA zone at an instant. */
function ianaOffsetMs(ms: number, iana: string): number {
	const parts = Object.fromEntries(
		formatter(iana, {
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23',
		})
			.formatToParts(new Date(ms))
			.map((part) => [part.type, Number(part.value)]),
	);
	const wall = Date.UTC(
		parts.year,
		parts.month - 1,
		parts.day,
		parts.hour,
		parts.minute,
		parts.second,
	);
	return wall - Math.floor(ms / 1000) * 1000;
}

function offsetMsAt(ms: number, tz: QuoteTimezone): number {
	const zone: SourceZone = SOURCE_ZONES[tz];
	return zone.kind === 'fixed' ? zone.offsetMinutes * MINUTE_MS : ianaOffsetMs(ms, zone.iana);
}

/**
 * Wall-clock ms (read as if UTC) -> UTC ms in an IANA zone. Ambiguous time (fall-back repeat):
 * the EARLIEST occurrence wins (01:30 on 2026-11-01 is 01:30 EDT = 05:30Z). Time inside the
 * spring-forward gap (02:30 on 2026-03-08) does not exist: it is shifted forward by the gap
 * (read with the pre-transition offset, so it becomes 03:30 EDT = 07:30Z).
 */
function ianaWallToUtcMs(wallMs: number, iana: string): number {
	const offsets = [
		...new Set([ianaOffsetMs(wallMs - DAY_MS, iana), ianaOffsetMs(wallMs + DAY_MS, iana)]),
	];
	const valid = offsets
		.map((offset) => wallMs - offset)
		.filter((candidate) => candidate + ianaOffsetMs(candidate, iana) === wallMs);
	return valid.length > 0 ? Math.min(...valid) : wallMs - offsets[0];
}

function validFields(match: RegExpExecArray, wall: Date): boolean {
	return (
		wall.getUTCFullYear() === Number(match[1]) &&
		wall.getUTCMonth() + 1 === Number(match[2]) &&
		wall.getUTCDate() === Number(match[3]) &&
		wall.getUTCHours() === Number(match[4]) &&
		wall.getUTCMinutes() === Number(match[5]) &&
		wall.getUTCSeconds() === Number(match[6] ?? 0)
	);
}

/**
 * Wire time "YYYY-MM-DD HH:MM[:SS[.fff]]" read as wall clock of the variant zone -> UTC instant.
 * An explicit `Z` or offset on the text wins (the live tables never send one). Null when unreadable.
 */
export function parseWallClock(value: string | null, tz: QuoteTimezone): Date | null {
	if (!value) return null;
	const match = WALL_CLOCK.exec(value.trim());
	if (!match) return null;
	const millis = match[7] ? Math.round(Number(match[7]) * 1000) : 0;
	const wall = new Date(
		Date.UTC(
			Number(match[1]),
			Number(match[2]) - 1,
			Number(match[3]),
			Number(match[4]),
			Number(match[5]),
			Number(match[6] ?? 0),
			millis,
		),
	);
	if (!validFields(match, wall)) return null;
	const explicit = match[8];
	if (explicit) {
		const offset = explicit === 'Z' ? 'Z' : explicit.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
		const date = new Date(
			`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${pad2(Number(match[6] ?? 0))}.${String(millis).padStart(3, '0')}${offset}`,
		);
		return Number.isNaN(date.getTime()) ? null : date;
	}
	const zone: SourceZone = SOURCE_ZONES[tz];
	const utcMs =
		zone.kind === 'fixed'
			? wall.getTime() - zone.offsetMinutes * MINUTE_MS
			: ianaWallToUtcMs(wall.getTime(), zone.iana);
	return new Date(utcMs);
}

/** "YYYY-MM-DD HH:MM:SS" on the wall clock of `tz` at the instant. */
export function formatInTimezone(value: ZonedInstant, tz: QuoteTimezone): string {
	const date = toDate(value);
	return stampUtcFields(new Date(date.getTime() + offsetMsAt(date.getTime(), tz)));
}

function offsetText(ms: number): string {
	const minutes = ms / MINUTE_MS;
	const sign = minutes < 0 ? '-' : '+';
	const abs = Math.abs(minutes);
	const hours = Math.floor(abs / 60);
	const rest = abs % 60;
	return `UTC${sign}${hours}${rest === 0 ? '' : `:${pad2(rest)}`}`;
}

/** "EST, UTC-5" (New York at the instant) or "UTC-6" / "UTC-3" (fixed zones). */
export function zoneAbbreviationOf(value: ZonedInstant, tz: QuoteTimezone): string {
	const date = toDate(value);
	const offset = offsetText(offsetMsAt(date.getTime(), tz));
	const zone: SourceZone = SOURCE_ZONES[tz];
	if (zone.kind === 'fixed') return offset;
	const abbreviation = formatter(zone.iana, { timeZoneName: 'short' })
		.formatToParts(date)
		.find((part) => part.type === 'timeZoneName')?.value;
	return abbreviation ? `${abbreviation}, ${offset}` : offset;
}

/** "New York (EST, UTC-5)", "Mexico (UTC-6)", "Rio (UTC-3)": the explicit zone label. */
export function timezoneLabel(tz: QuoteTimezone, at: ZonedInstant = new Date()): string {
	return `${SOURCE_ZONES[tz].name} (${zoneAbbreviationOf(at, tz)})`;
}

/**
 * View of one wire time. `source` is the zone the wire text is stored in; `display` the zone shown
 * (defaults to `source`, then the wire text is returned verbatim). Null when the text is unreadable.
 */
export function toZonedView(
	wire: string | null,
	source: QuoteTimezone,
	display: QuoteTimezone = source,
): ZonedView | null {
	const instant = parseWallClock(wire, source);
	if (!instant || wire === null) return null;
	return {
		local: display === source ? wire : formatInTimezone(instant, display),
		offset: zoneAbbreviationOf(instant, display),
		utc: `${stampUtcFields(instant)} UTC`,
	};
}
