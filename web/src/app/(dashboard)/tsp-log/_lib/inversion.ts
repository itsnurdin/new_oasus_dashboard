/**
 * Side and broker order of a TSP Log row. Pure. DECIDED (operator D-51, 2026-12-15; D60):
 * - only a Set Story AO / AC label is an order (`broker-orders.ts`); every other row has no broker order (a dash);
 * - no inversion in a tSP: the broker order is the side as read;
 * - in an iSP the broker order of an `InV` action is the OPPOSITE of what is read. An InV opening action read as Buy
 *   (BA(o)) is sent to the broker as SELL (short), one read as Short (SA(o)) as BUY;
 * - the closing of that position closes the ticket that was opened, so the broker close side is the opposite of the
 *   broker open side.
 * The side as read comes only from the pipeline (B) row: EntryType / ExitType prefix `BA` = buy, `SA` = short,
 * `FSA` = shadow action (an AO read as FSA opens no ticket; an AC read as FSA still closes an existing ticket, F1). The
 * sst has no side. An InV record is a Set Story record whose
 * story_action starts with `InV `.
 */
export type SideRead = 'Buy' | 'Short' | 'Shadow' | '?';
export type Phase = 'open' | 'close';

const TYPE_PREFIX = /^(BA|SA|FSA)\((o|c)\)/;
const SIDE_OF_PREFIX: Record<string, SideRead> = { BA: 'Buy', SA: 'Short', FSA: 'Shadow' };
const INV_PREFIX = /^InV\s+(\S.*)$/;
const TAG = /\s*\{[^}]*\}/g;

export const NO_ORDER = 'No order (shadow)';
/** A chart in the eGVA state (from an `eGVA #tSP-N` record to its dePrio) never trades (D-50, D-51 E5). */
export const NO_ORDER_EGVA = 'No order (eGVA holder)';
/** A record with `#shadowVoid` never opens an order (D-51 E1, E11). */
export const NO_ORDER_SHADOWVOID = 'No order (shadowVoid)';
/** An InV AO outside an iSP window is no order (D-51 E4). */
export const NO_ORDER_INV_OUTSIDE = 'No order (InV outside iSP)';
/** An AO the machine reports as an anomaly (InV AO after the dePrio row, a plain FrA AO inside an iSP window). */
export const NO_ORDER_ANOMALY = 'No order (anomaly)';
/** An AC of a ticket opened on an earlier trading day: not sent, the operator closes it by hand (D-51 E3). */
export const NO_ORDER_STALE = 'No order (stale ticket)';
/** A plain FrA AO outside every tSP / iSP window is never an order (D-51 F3, fail closed). */
export const NO_ORDER_OUTSIDE_WINDOW = 'No order (outside window)';
/** An AO outside the real execute time of its zone (D-56). */
export const NO_ORDER_OUTSIDE_EXECUTE = 'No order (outside execute time)';
/** An AC with no open ledger ticket of its chart and position key. */
export const NO_ORDER_NO_TICKET = 'No order (no open ticket)';

/** Side read of an EntryType / ExitType value: null when empty, `?` when the prefix is not BA / SA / FSA. */
export function sideOfType(value: string): SideRead | null {
	const text = value.trim();
	if (text === '') return null;
	const match = TYPE_PREFIX.exec(text);
	return match?.[1] ? (SIDE_OF_PREFIX[match[1]] ?? '?') : '?';
}

/** `open` for `(o)`, `close` for `(c)`, null when the value has no recognised prefix. */
export function phaseOfType(value: string): Phase | null {
	const match = TYPE_PREFIX.exec(value.trim());
	return match ? (match[2] === 'o' ? 'open' : 'close') : null;
}

/** The InV label of a story_action (`InV FrA1-nMR AO` -> `FrA1-nMR AO`, phase from AO / AC) or null. */
export function invOf(
	storyAction: string | null | undefined,
): { readonly label: string; readonly phase: Phase | null } | null {
	const match = INV_PREFIX.exec((storyAction ?? '').trim());
	if (!match?.[1]) return null;
	const label = match[1].trim();
	const phase = label.endsWith(' AO') ? 'open' : label.endsWith(' AC') ? 'close' : null;
	return { label, phase };
}

/** One AQGTAtype part as a story label: its `{range = N minutes}` tags dropped, trimmed. */
export const storyLabelOf = (part: string): string => part.replace(TAG, '').trim();

/**
 * The Side (read) text of a row (D66): the ACTION as read, `Open Buy` / `Close Buy` / `Open Short` / `Close Short`. A
 * Shadow side, an unknown side (`?`) and a side whose phase is unknown keep their bare text; no side is null.
 */
export function sideActionOf(side: SideRead | null, phase: Phase | null): string | null {
	if (side === null) return null;
	if (side === 'Shadow' || side === '?' || phase === null) return side;
	return `${phase === 'open' ? 'Open' : 'Close'} ${side}`;
}

/**
 * The broker order text (D66): the ORDER and the POSITION it opens or closes, `Open SHORT (SELL)`, `Open LONG (BUY)`,
 * `Close SHORT (BUY)`, `Close LONG (SELL)`. `side` is the side read of the position (the AO that opened it), `inverted`
 * is true for an InV record inside an iSP window. A Buy position is opened by a BUY and closed by a SELL, a Short one
 * opened by a SELL and closed by a BUY; inversion flips the broker side of both the open and the close.
 */
export function brokerOrderOf(
	side: SideRead | null,
	phase: Phase | null,
	inverted: boolean,
): string | null {
	if (side === null) return null;
	if (side === 'Shadow') return NO_ORDER;
	if (side === '?' || phase === null) return '?';
	const buyOpen = side === 'Buy';
	const brokerBuy = phase === 'open' ? buyOpen !== inverted : buyOpen === inverted;
	if (phase === 'open') return brokerBuy ? 'Open LONG (BUY)' : 'Open SHORT (SELL)';
	return brokerBuy ? 'Close SHORT (BUY)' : 'Close LONG (SELL)';
}
