import { formatEtDateTime, labelOf, type TradingDay } from '@/lib/trading-day';
import type { OwnerMark, OwnerPointer } from '@/types/sst';

/**
 * Texts of D44 (the owner day of an sst record). Pure strings: the pill, the pointer line and their `title`s. Clock
 * values are ET, as stored (D19). The counters (#Set, 0SP / 1SP, #tSP) are counted by System C on the clock day and are
 * never renumbered; the pill and its title say so.
 */
const COUNTED_BY_C =
	'counted by C on the clock day: #Set / 0SP / 1SP / #tSP numbers stay as stored';

const minuteOf = (clock: string) => `${clock.slice(0, 16)} ET`;

/** Visible word of the pill on the owner day: `clock day 16-17 Oct`. */
export function ownerPillLabel(mark: OwnerMark): string {
	return `clock day ${labelOf(mark.clockDay)}`;
}

/** Title of the pill: chart, stored clock day, owner day, ET minute, MC and the counter note. */
export function ownerPillNote(timestamp: string, mark: OwnerMark): string {
	let stored = timestamp;
	try {
		stored = formatEtDateTime(timestamp);
	} catch {
		// Unparseable stored time: the raw text is shown (nothing hidden).
	}
	return `${mark.chart} · stored clock day ${labelOf(mark.clockDay)} (${stored}) · listed on its owner day ${labelOf(mark.ownerDay)}: MC ${mark.mcId} started ${minuteOf(mark.mcStart)} · ${COUNTED_BY_C}`;
}

/** Screen-reader text of the pill (the full note stays in the title). */
export function ownerPillSrNote(mark: OwnerMark): string {
	return `${mark.chart}: stored on clock day ${labelOf(mark.clockDay)}, listed on ${labelOf(mark.ownerDay)}`;
}

const recordNoun = (count: number) => (count === 1 ? 'record' : 'records');

/**
 * The pointer line is `lead` + the owner-day `label` (a link) + `tail`:
 * `1 record of this clock window belongs to 15-16 Oct (MC a started 2026-10-16 09:00 ET), listed there`.
 */
export function ownerPointerParts(pointer: OwnerPointer): {
	lead: string;
	label: string;
	day: TradingDay;
	tail: string;
} {
	return {
		lead: `${pointer.count} ${recordNoun(pointer.count)} of this clock window ${pointer.count === 1 ? 'belongs' : 'belong'} to `,
		label: labelOf(pointer.ownerDay),
		day: pointer.ownerDay,
		tail: ` (MC ${pointer.mcId} started ${minuteOf(pointer.mcStart)}), listed there`,
	};
}

/** Title of a pointer line: chart, both trading days, the MC start and the stored minutes of the records. */
export function ownerPointerTitle(pointer: OwnerPointer): string {
	const span =
		pointer.first === pointer.last
			? minuteOf(pointer.first)
			: `${minuteOf(pointer.first)} .. ${minuteOf(pointer.last)}`;
	return `${pointer.chartLabel} · ${labelOf(pointer.clockDay)} (${pointer.clockDay}) · ${pointer.count} ${recordNoun(pointer.count)} at ${span} belong to ${labelOf(pointer.ownerDay)} (${pointer.ownerDay}): MC ${pointer.mcId} started ${minuteOf(pointer.mcStart)} · ${COUNTED_BY_C}`;
}
