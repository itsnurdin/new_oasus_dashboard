import type { ChartMarker } from '@/lib/chart-view/markers';
import { TPPDL } from './cycle-events';

/**
 * Families of the Cycle events for the lane filter and the pill style: the TpPdL anchor, one
 * family per MR number (MRnE and MRn+0 belong to MRn) and the MC end (MCEND and every cMCE part).
 * The label itself always stays verbatim; the family only groups.
 */
export type CycleFamily = string;

export const ALL_CYCLES = 'all';
export const MC_END_FAMILY = 'MCE';

const MR_FAMILY = /^MR(\d+)/;

export function cycleFamilyOf(label: string): CycleFamily {
	if (label === TPPDL) return TPPDL;
	const mr = MR_FAMILY.exec(label);
	if (mr) return `MR${mr[1]}`;
	return MC_END_FAMILY;
}

/** Pill style of a family: the anchor is dashed, the MC end is bold, every MR family is plain. */
export type FamilyTone = 'anchor' | 'mr' | 'end';

export function familyTone(family: CycleFamily): FamilyTone {
	if (family === TPPDL) return 'anchor';
	if (family === MC_END_FAMILY) return 'end';
	return 'mr';
}

export interface FamilyOption {
	readonly value: CycleFamily;
	readonly label: string;
	readonly count: number;
}

const FAMILY_LABEL: Readonly<Record<string, string>> = {
	[TPPDL]: 'TpPdL anchor',
	[MC_END_FAMILY]: 'MCEND / cMCE',
};

function familyRank(family: CycleFamily): number {
	if (family === TPPDL) return 0;
	if (family === MC_END_FAMILY) return Number.MAX_SAFE_INTEGER;
	return Number(MR_FAMILY.exec(family)?.[1] ?? 0);
}

/** One option per family present (TpPdL, MR1, MR2 ..., MCEND / cMCE) after "All cycles", with counts. */
export function familyOptions(markers: readonly ChartMarker[]): FamilyOption[] {
	const counts = new Map<CycleFamily, number>();
	for (const marker of markers) {
		if (marker.kind !== 'cycle') continue;
		const family = cycleFamilyOf(marker.text);
		counts.set(family, (counts.get(family) ?? 0) + 1);
	}
	const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
	const families = [...counts.keys()].sort((a, b) => familyRank(a) - familyRank(b));
	return [
		{ value: ALL_CYCLES, label: 'All cycles', count: total },
		...families.map((family) => ({
			value: family,
			label: FAMILY_LABEL[family] ?? `${family} / ${family}E / ${family}+0`,
			count: counts.get(family) ?? 0,
		})),
	];
}

/** Whether a Cycle marker passes the lane filter; every other kind passes. */
export function passesFamily(marker: ChartMarker, filter: CycleFamily): boolean {
	if (marker.kind !== 'cycle' || filter === ALL_CYCLES) return true;
	return cycleFamilyOf(marker.text) === filter;
}
