import {
	assignMcOwnership,
	dayOfClock,
	type McOwnedRow,
	type McRowInput,
	normaliseClock,
} from '@/lib/mc-ownership';
import { addTradingDays, type TradingDay, zoneSpecOf } from '@/lib/trading-day';

/**
 * D44: the OWNER day of an sst record. Clock values are ET, as stored (D19).
 *
 * The API cuts sst by the clock (trading day D of the zone: [D-1 17:00, D 17:00) in Zone 1, `windowOf` of `zone` else), but
 * an MC that started before the day cut and is still
 * running belongs to the trading day it started in (D40, D41). A record that the System C engine counted AFTER 17:00 while
 * its MC had not ended (fxeth 17 Oct 06:55 `0SP pink cMCE`, MC started 16 Oct) therefore belongs to the MC's start day.
 * The record is matched to the pipeline row of its chart and ET minute (`sst.timestamp[:16] == time[:16]`); sst has no
 * `mc_id`. The stored record is never changed; only the day that lists it.
 *
 * D49 (F5, operator 2026-12-11 'Yes set story juga'): the owner day is the one the Single Story lists (D45, D48): the
 * trading day of the MC's TpPdLtime (the first row when it has none), read by `assignMcOwnership`. `mcStart` of a decision
 * is that start clock. Counters (`#Set=N`, `#setjoin=N`, `#tSP-N`) stay as stored; the 'clock day' pill explains a move.
 *
 * SAFE RULE. A record moves ONLY when
 *  - every candidate MC at its chart + minute has an owner day strictly earlier than the record's clock day, and (2+
 *    candidates: a closing MC and a new one in one minute) they all agree on that day; or
 *  - no pipeline row of the minute carries an MC and exactly ONE MC span [first row, last row] of the chart covers it.
 * Every doubt keeps the clock day: an owner day that is not earlier, candidates that disagree, no or several covering
 * MCs, an MC whose first row lies on the first loaded date (its start may be earlier), an owner day more than
 * `OWNER_LOOKAHEAD_DAYS` before the clock day (the owner day page never reads that clock window), a truncated or missing
 * load, an unparseable timestamp. A record never moves to a LATER day. The adoption of an id-less row (D35) is the one of
 * `assignMcOwnership`; no ownership rule is repeated here.
 */

/** Clock windows after the requested day that can hold a record owned by it (an MC lasts up to 3 trading days). */
export const OWNER_LOOKAHEAD_DAYS = 3;
/** Calendar dates of pipeline rows read before the first requested day, so the start of a 4-day MC is loaded. */
export const OWNER_LOOKBACK_DATES = 5;

export type OwnerReason =
	| 'own'
	| 'moved'
	| 'kept-owner-not-earlier'
	| 'kept-disagree'
	| 'kept-no-mc'
	| 'kept-ambiguous'
	| 'kept-open-start'
	| 'kept-beyond-lookahead'
	| 'kept-truncated'
	| 'kept-no-rows'
	| 'kept-unparsed';

export interface OwnerDecision {
	/** Trading day of the stored clock; null when the timestamp does not parse. */
	readonly clockDay: TradingDay | null;
	/** Day that lists the record: `clockDay` unless `moved`; null with `clockDay`. */
	readonly ownerDay: TradingDay | null;
	readonly moved: boolean;
	readonly reason: OwnerReason;
	/** The MC the record moved with; '' when it did not move. */
	readonly mcId: string;
	/** Clock the MC started at (its TpPdL, else its first row; `YYYY-MM-DD HH:MM:SS`); null when it did not move. */
	readonly mcStart: string | null;
}

export interface OwnerIndexInput {
	/** Every loaded pipeline row of ONE chart; null while they are not loaded (every record keeps its clock day). */
	readonly rows: readonly McRowInput[] | null;
	/** First calendar date (`YYYY-MM-DD`) the loaded rows cover; null = the data starts there. */
	readonly loadedFrom: string | null;
	/** The row limit cut the load (`capped`): nothing is trusted. */
	readonly truncated: boolean;
	/** Zone of the records and the rows (default Zone 1): the day cut of the clock days and the owner days. */
	readonly zone?: string | null;
}

export interface OwnerIndex {
	readonly decide: (timestamp: string) => OwnerDecision;
}

interface McSpanOf {
	/** Minute of the first / last pipeline row of the MC (the minutes a record without a row can lie in). */
	readonly first: string;
	readonly last: string;
	/** Clock that decides the owner day: the TpPdL, else the first row (D49). */
	readonly start: string;
	/** Clock of the first pipeline row: an MC whose first row lies on the first loaded date may start earlier. */
	readonly firstRow: string;
}

const keep = (clockDay: TradingDay | null, reason: OwnerReason): OwnerDecision => ({
	clockDay,
	ownerDay: clockDay,
	moved: false,
	reason,
	mcId: '',
	mcStart: null,
});

function byMinuteOf(owned: readonly McOwnedRow<McRowInput>[]) {
	const byMinute = new Map<string, McOwnedRow<McRowInput>[]>();
	const spans = new Map<string, McSpanOf>();
	for (const entry of owned) {
		if (entry.mcId === '' || entry.mcStart === null || entry.mcLast === null) continue;
		const clock = normaliseClock(entry.row.time);
		if (clock === null) continue;
		const minute = clock.slice(0, 16);
		byMinute.set(minute, [...(byMinute.get(minute) ?? []), entry]);
		if (!spans.has(entry.mcId)) {
			spans.set(entry.mcId, {
				first: entry.mcStart.slice(0, 16),
				last: entry.mcLast.slice(0, 16),
				start: entry.ownerStart ?? entry.mcStart,
				firstRow: entry.mcStart,
			});
		}
	}
	return { byMinute, spans };
}

/** Decides the owner day of the records of ONE chart against its loaded pipeline rows (build once, ask per record). */
export function createOwnerIndex(input: OwnerIndexInput): OwnerIndex {
	const { rows, loadedFrom, truncated, zone } = input;
	const { byMinute, spans } = rows
		? // D49 (F5): the owner day is the same one the Single Story lists (D45): the trading day of the MC's TpPdLtime.
			byMinuteOf(assignMcOwnership(rows, (row) => row, zone))
		: { byMinute: new Map(), spans: new Map<string, McSpanOf>() };
	const openStart = (start: string) => loadedFrom !== null && start.slice(0, 10) <= loadedFrom;

	function moveTo(
		clockDay: TradingDay,
		ownerDay: TradingDay,
		mcId: string,
		mcStart: string,
	): OwnerDecision {
		// The page of the owner day reads the clock windows D .. D+OWNER_LOOKAHEAD_DAYS only: a record further on would be
		// listed on no page when the pages are viewed one day at a time.
		if (addTradingDays(ownerDay, OWNER_LOOKAHEAD_DAYS) < clockDay)
			return keep(clockDay, 'kept-beyond-lookahead');
		return { clockDay, ownerDay, moved: true, reason: 'moved', mcId, mcStart };
	}

	function decide(timestamp: string): OwnerDecision {
		const clock = normaliseClock(timestamp);
		const clockDay = dayOfClock(clock, zone);
		if (clock === null || clockDay === null) return keep(null, 'kept-unparsed');
		if (truncated) return keep(clockDay, 'kept-truncated');
		if (rows === null) return keep(clockDay, 'kept-no-rows');
		const minute = clock.slice(0, 16);
		const candidates: McOwnedRow<McRowInput>[] = byMinute.get(minute) ?? [];
		if (candidates.length > 0) {
			const owners = new Set(candidates.map((entry) => entry.ownerDay));
			if (owners.size === 1 && owners.has(clockDay)) return keep(clockDay, 'own');
			if (candidates.some((entry) => entry.ownerDay === null || entry.ownerDay >= clockDay))
				return keep(clockDay, 'kept-owner-not-earlier');
			if (owners.size > 1) return keep(clockDay, 'kept-disagree');
			const first = [...candidates].sort((a, b) =>
				(a.mcStart ?? '') < (b.mcStart ?? '') ? -1 : 1,
			)[0];
			if (candidates.some((entry) => entry.mcStart === null || openStart(entry.mcStart)))
				return keep(clockDay, 'kept-open-start');
			return moveTo(
				clockDay,
				[...owners][0] as TradingDay,
				first.mcId,
				first.ownerStart ?? first.mcStart ?? '',
			);
		}
		const covering = [...spans.entries()].filter(
			([, span]) => span.first <= minute && minute <= span.last,
		);
		if (covering.length === 0) return keep(clockDay, 'kept-no-mc');
		if (covering.length > 1) return keep(clockDay, 'kept-ambiguous');
		const [mcId, span] = covering[0];
		const ownerDay = dayOfClock(span.start, zone);
		if (ownerDay === clockDay) return keep(clockDay, 'own');
		// No `ownerDay > clockDay` case: a covering span has `first <= minute`, the trading day never decreases with the
		// clock and the day cut lies on a minute boundary, so the start day is at most the record clock day.
		if (ownerDay === null) return keep(clockDay, 'kept-unparsed');
		if (openStart(span.firstRow)) return keep(clockDay, 'kept-open-start');
		return moveTo(clockDay, ownerDay, mcId, span.start);
	}

	return { decide };
}

/**
 * Calendar dates of pipeline rows a page of the trading days `start..end` needs: the owner of a record in the clock
 * windows `start..end+3` starts at most 4 trading days before it (`OWNER_LOOKBACK_DATES`). A Zone 3 day runs to 04:59 of the
 * next date, so its last window needs one date more.
 */
export function ownerSpanOf(
	range: { start: TradingDay; end: TradingDay },
	zone?: string | null,
): {
	from: TradingDay;
	to: TradingDay;
} {
	const spec = zoneSpecOf(zone);
	const endShift = spec.configured ? spec.startDateShift + 1 : 0;
	return {
		from: addTradingDays(range.start, -OWNER_LOOKBACK_DATES),
		to: addTradingDays(range.end, OWNER_LOOKAHEAD_DAYS + endShift),
	};
}
