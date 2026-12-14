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
