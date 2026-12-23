import { dayOfClock, type McOwnedRow, normaliseClock } from '@/lib/mc-ownership';
import { labelOf } from '@/lib/trading-day';

/**
 * Rule S (D36), display only: an MC that has no MCEND row but is followed, on the same chart, by a
 * LATER MC is "closed without MCEND" instead of "still running". Clock values are ET, as-is (D19).
 *
 * Evidence (Sept + Oct 2026 files): the engine silently deletes a running MC when a new one appears
 * (supersede rule) and writes no close row; fxeth 3d82ee22 and aeth 637f8ad6 were replaced 6 and 7 min
 * after their last row, abtc 1c0ae6a6 (cause inferred) 318 min after.
 *
 * This module never touches ownership: `mcEnd`, `running`, ownerDay and every count stay as
 * `assignMcOwnership` computed them. It reads the owned rows of ONE chart in one pass.
 *
 * - "later MC": the first row with a STORED MC_id of another MC at or after the last row of this MC
 *   (an adopted id-less row never starts an MC and is never a close row here).
 * - "replaced": that MC starts within `REPLACED_WITHIN_MINUTES` of the last row.
 */
export const REPLACED_WITHIN_MINUTES = 15;

export interface McNext {
	readonly mcId: string;
	/** Clock "YYYY-MM-DD HH:MM:SS" of its first stored-id row. */
	readonly start: string;
	readonly gapMinutes: number;
}

export interface McClosure {
	/** Clock "YYYY-MM-DD HH:MM:SS" of the last row listed with the MC (an adopted row counts). */
	readonly lastRow: string;
	readonly next: McNext;
	/** `next` starts within `REPLACED_WITHIN_MINUTES` of `lastRow`. */
	readonly replaced: boolean;
}

interface McFacts {
	last: string;
	firstStored: string | null;
	ended: boolean;
}

interface McStart {
	readonly mcId: string;
	readonly start: string;
}

const MINUTE_MS = 60_000;

function minutesBetween(from: string, to: string): number {
	const at = (clock: string) => Date.parse(`${clock.replace(' ', 'T')}Z`);
	return Math.round((at(to) - at(from)) / MINUTE_MS);
}

/** Last clock, first stored-id clock and MCEND flag of every MC; rows come in time order. */
function factsOf<T>(
	owned: readonly McOwnedRow<T>[],
	timeOf: (row: T) => string,
): Map<string, McFacts> {
	const facts = new Map<string, McFacts>();
	for (const entry of owned) {
		const clock = entry.mcId === '' ? null : normaliseClock(timeOf(entry.row));
		if (clock === null) continue;
		const known = facts.get(entry.mcId) ?? {
			last: clock,
			firstStored: null,
			ended: entry.mcEnd !== null,
		};
		if (clock > known.last) known.last = clock;
		if (!entry.adopted && (known.firstStored === null || clock < known.firstStored))
			known.firstStored = clock;
		facts.set(entry.mcId, known);
	}
	return facts;
}

/** MC starts in time order (stable). */
function startsOf(facts: ReadonlyMap<string, McFacts>): McStart[] {
	const starts: McStart[] = [];
	for (const [mcId, known] of facts)
		if (known.firstStored !== null) starts.push({ mcId, start: known.firstStored });
	return starts.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** The first start at or after `clock` that is not `own`; null when none. */
function nextStart(starts: readonly McStart[], clock: string, own: string): McStart | null {
	let low = 0;
	let high = starts.length;
	while (low < high) {
		const mid = (low + high) >> 1;
		if ((starts[mid]?.start ?? '') < clock) low = mid + 1;
		else high = mid;
	}
	for (let index = low; index < starts.length; index += 1) {
		const found = starts[index];
		if (found && found.mcId !== own) return found;
	}
	return null;
}

/** MC id -> closure, only for the MCs that are closed without MCEND (one pass over one chart). */
export function closuresOf<T>(
	owned: readonly McOwnedRow<T>[],
	timeOf: (row: T) => string,
): ReadonlyMap<string, McClosure> {
	const facts = factsOf(owned, timeOf);
	const starts = startsOf(facts);
	const closures = new Map<string, McClosure>();
	for (const [mcId, known] of facts) {
		if (known.ended) continue;
		const found = nextStart(starts, known.last, mcId);
		if (found === null) continue;
		const gapMinutes = minutesBetween(known.last, found.start);
		closures.set(mcId, {
			lastRow: known.last,
			next: { mcId: found.mcId, start: found.start, gapMinutes },
			replaced: gapMinutes <= REPLACED_WITHIN_MINUTES,
		});
	}
	return closures;
}

const minuteOf = (clock: string): string => `${clock.slice(0, 16)} ET`;

/**
 * The MCEND and last-row clocks when a row of the MC that is NOT an MCEND row lies in a later minute than its first
 * MCEND row (D40); else null. `lastNonEnd` is the clock of the last such row (`mcLastNonEnd`; it defaults to `last`).
 * A second MCEND row after the first (pbtc 5012cb07) is no row "after the MCEND": the note stays off.
 */
export function mcAfterEnd(
	end: string | null,
	last: string | null,
	lastNonEnd: string | null | undefined = last,
): { readonly end: string; readonly last: string } | null {
	return end !== null &&
		last !== null &&
		lastNonEnd !== null &&
		lastNonEnd.slice(0, 16) > end.slice(0, 16)
		? { end, last }
		: null;
}

/**
 * End text of an MC card or header: the MCEND clock, "closed without MCEND ...", or "still running". When rows of the
 * MC follow its MCEND row (`last` = clock of its last row, D40) it reads "<MCEND minute>, last row <last row>": the span
 * ends at its cMCE (operator, 2026-12-11) and the last row follows it.
 */
export function mcEndText(
	end: string | null,
	closure: McClosure | null,
	last: string | null = null,
	lastNonEnd: string | null | undefined = last,
): string {
	const after = mcAfterEnd(end, last, lastNonEnd);
	if (after) return `${minuteOf(after.end)}, last row ${minuteOf(after.last)}`;
	if (end !== null) return minuteOf(end);
	if (closure === null) return 'still running';
	const replaced = closure.replaced ? `, replaced by ${closure.next.mcId}` : '';
	return `closed without MCEND, last row ${minuteOf(closure.lastRow)}${replaced}`;
}

/**
 * Tooltip of the span of an MC whose rows follow its MCEND row: chart, the trading day the MC STARTED (its owner day,
 * not the day of the MCEND row), and the full date + time (ET) of the start, the MCEND row and the last row.
 */
export function mcAfterEndTitle(
	chart: string,
	start: string,
	end: string,
	last: string,
	zone?: string | null,
): string {
	const day = dayOfClock(normaliseClock(start), zone);
	const where = day === null ? chart : `${chart} · ${labelOf(day, zone)}`;
	return `${where} · MC started ${minuteOf(start)}; MCEND row ${minuteOf(end)}; rows of the same MC_id follow it until ${minuteOf(last)} and stay in the trading day the MC started`;
}

/** Tooltip of that text: chart, trading day, date + time (ET) of the last row and of the next MC. */
export function mcClosureTitle(chart: string, closure: McClosure, zone?: string | null): string {
	const day = dayOfClock(closure.lastRow, zone);
	const where = day === null ? chart : `${chart} · ${labelOf(day, zone)}`;
	const { next } = closure;
	const far = closure.replaced ? '' : ' (too far to call a replacement)';
	return `${where} · no MCEND row in the data; last row ${minuteOf(closure.lastRow)}; the next MC ${next.mcId} starts ${minuteOf(next.start)}, ${next.gapMinutes} min later${far}`;
}
