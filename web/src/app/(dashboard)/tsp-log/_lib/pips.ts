/**
 * Decimal-safe pips (D58). `sst.pips` is numeric(10,2): every value is a whole number of 1/100 pip. A sum is
 * done on those integers ("centis"), so 0.1 + 0.2 never prints 0.30000000000000004. Null means "no value" and
 * stays a dash; it is never 0 (web rule 11).
 */

/** Whole 1/100 pips of a stored pips value (JSON number of the API). */
export function toCentis(pips: number): number {
	return Math.round(pips * 100);
}

/** Sum of centis; null when there is nothing to sum (every value null or an empty list). */
export function sumCentis(values: readonly (number | null)[]): number | null {
	let sum: number | null = null;
	for (const value of values) {
		if (value !== null) sum = (sum ?? 0) + value;
	}
	return sum;
}

/** `-5` -> `-0.05`, `840` -> `8.40`: the stored scale of two decimals, the minus kept, no plus sign. */
export function formatCentis(centis: number): string {
	const sign = centis < 0 ? '-' : '';
	const abs = Math.abs(centis);
	const whole = Math.floor(abs / 100);
	const fraction = String(abs % 100).padStart(2, '0');
	return `${sign}${whole}.${fraction}`;
}

/** Cell text: the formatted value, or an em dash for null. */
export function centisText(centis: number | null): string {
	return centis === null ? '—' : formatCentis(centis);
}

/**
 * D69 (operator 2026-12-21, "any xPip (AQH, vGVA, any xPip) jangan di show pips ... only FrA"): the TSP Log counts and
 * shows the pips of the FrA records only (`FrAn-cMR|nMR AO|AC`, with or without the `InV ` prefix and the `| ...` tail).
 * An xPip record (AQH, vGVA, pink / Blue VA2, preAQ, ShadowBlue ...) and every other record keeps its row and its status
 * but contributes NO pips: the Pips column shows a dash and the Total pips never includes it. The stored `sst.pips` value is
 * untouched (the Set Story page still shows it); this is a display / total rule of the TSP Log only.
 */
const FRA_RECORD = /^(?:InV\s+)?FrA\d+-(?:cMR|nMR)\s+(?:AO|AC)\b/;

/** The pips a record contributes to the TSP Log: its `sst.pips` for a FrA record, otherwise null (a dash). */
export function countedPips(record: {
	readonly pips: number | null;
	readonly storyAction: string | null;
}): number | null {
	if (record.pips === null || record.storyAction === null) return null;
	return FRA_RECORD.test(record.storyAction.trim()) ? record.pips : null;
}

/** D69: the record type shown as a bullet in the Status column: `FrA` (counts pips), `xPip` (never counts pips), else none. */
export type RecordType = 'FrA' | 'xPip';

export function recordTypeOf(action: string | null | undefined): RecordType | null {
	const text = (action ?? '').trim();
	if (FRA_RECORD.test(text)) return 'FrA';
	return /x-?pip/i.test(text) ? 'xPip' : null;
}
