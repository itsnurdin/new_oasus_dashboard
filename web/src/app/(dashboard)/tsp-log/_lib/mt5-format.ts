/**
 * Number and time text of the MT5 columns (D61). Pure. A null is a dash, never 0; an MT5 `0` (S/L, T/P "not set",
 * a zero swap) stays `0`.
 */
export const MT5_DASH = '—';

const MIN_DECIMALS = 2;
const MAX_DECIMALS = 8;

/**
 * Decimal text of an MT5 number: trailing zeros trimmed down to 2 decimals, at most 8 (the ledger holds numeric(18,8)),
 * `0` for zero, a dash for null. `1477.08` -> `1477.08`, `0.01` -> `0.01`, `104188` -> `104188.00`, `-0.06` -> `-0.06`.
 */
export function mt5Number(value: number | null): string {
	if (value === null || !Number.isFinite(value)) return MT5_DASH;
	if (value === 0) return '0';
	const fixed = value.toFixed(MAX_DECIMALS);
	const [whole = '', fraction = ''] = fixed.split('.');
	let kept = fraction;
	while (kept.length > MIN_DECIMALS && kept.endsWith('0')) kept = kept.slice(0, -1);
	return `${whole}.${kept}`;
}

/** Plain decimal text with no trailing zeros (`1` -> `1`, `100000` -> `100000`, `0.1` -> `0.1`), a dash for null (lot size unit). */
export function mt5Plain(value: number | null): string {
	if (value === null || !Number.isFinite(value)) return MT5_DASH;
	return String(Number(value.toFixed(MAX_DECIMALS)));
}

/** Fixed 2-decimal text of an account amount (equity, margin), a dash for null. */
export const mt5Amount = (value: number | null): string =>
	value === null || !Number.isFinite(value) ? MT5_DASH : value.toFixed(MIN_DECIMALS);

/** The MT5 ticket as a plain integer text, a dash for null. */
export const mt5Ticket = (value: number | null): string =>
	value === null ? MT5_DASH : String(Math.trunc(value));

/** Sign of a money value for the colour (negative -> destructive, positive -> success); null and zero have none. */
export function mt5Sign(value: number | null): -1 | 0 | 1 | null {
	if (value === null) return null;
	return value > 0 ? 1 : value < 0 ? -1 : 0;
}

const ET_ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})([+-]\d{2}:\d{2})$/;

/**
 * `Fill time (ET)` text of an ET timestamp with offset: `2026-12-17T10:08:08-05:00` -> `2026-12-17 10:08:08 ET`. The
 * API already holds the conversion (D-28); the web never converts the broker label itself. Null (the executor could
 * not convert the label, fail closed) and a text that is not an ET ISO timestamp give null.
 */
export function etFillText(timeEt: string | null): string | null {
	if (timeEt === null) return null;
	const match = ET_ISO.exec(timeEt);
	return match ? `${match[1]} ${match[2]} ET` : null;
}
