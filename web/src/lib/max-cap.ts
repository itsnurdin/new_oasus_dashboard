import type { SstRecord } from '@/schemas/sst';

/**
 * Max CAP of an sst record (D25, D26): `max_cap` (V of the event) and `max_cap_cum` (running sum of
 * the trading day toward the CAP-01 goal 25p, or the CAP-02 goal 17.5p on an InV row). Pure: the
 * Set Story tables and the Chart tooltip share it.
 */
/** CAP-01 goal (normal rows) and CAP-02 goal (InV rows) of the running Max CAP sum, in pips (D25). */
export const MAX_CAP_GOAL_PIPS = 25;
export const INV_MAX_CAP_GOAL_PIPS = 17.5;

export interface MaxCap {
	/** `max_cap`: V of this event (0 is a real 0), null when not stored. */
	readonly value: number | null;
	/** `max_cap_cum`: running sum right after this event, null when not stored. */
	readonly cumulative: number | null;
	/** 25 (CAP-01) or 17.5 (CAP-02: an `{InV MaxCap ..}` token, else a story_action starting with `InV`). */
	readonly goal: number;
}

/** The fields Max CAP reads (the Chart page passes its own marker source). */
export type MaxCapSource = Pick<SstRecord, 'max_cap' | 'max_cap_cum' | 'glossary' | 'story_action'>;

/** The glossary token decides (system C picks the sum from it); the story_action prefix is the fallback. */
function isInversionCap(record: MaxCapSource): boolean {
	const token = record.glossary.find((entry) => /^\{(InV )?MaxCap /.test(entry));
	if (token !== undefined) return token.startsWith('{InV MaxCap');
	return record.story_action?.startsWith('InV') ?? false;
}

/** Max CAP of a record (D25, D26); null when the row carries neither field (renders a dash). */
export function maxCapOf(record: MaxCapSource): MaxCap | null {
	const value = record.max_cap ?? null;
	const cumulative = record.max_cap_cum ?? null;
	if (value === null && cumulative === null) return null;
	const goal = isInversionCap(record) ? INV_MAX_CAP_GOAL_PIPS : MAX_CAP_GOAL_PIPS;
	return { value, cumulative, goal };
}
