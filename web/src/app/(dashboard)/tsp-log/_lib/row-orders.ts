import { storyCharParts } from '@/lib/pipeline-columns';
import { noOrderText, type OrderDecision } from './broker-orders';
import {
	brokerOrderOf,
	type Phase,
	type SideRead,
	sideActionOf,
	sideOfType,
	storyLabelOf,
} from './inversion';
import type { TspRow } from './tsp-view';

/**
 * Joins the order records of `broker-orders.ts` to the pipeline (B) rows of their chart-minute and gives each row its
 * side as read and its Broker order. Pure. DECIDED (D-51 E2, E9): only a row joined to an order record has a Broker
 * order; every other row shows a dash (null). The side as read comes only from the B row; a label that matches no
 * row, and no row without a story label of its own, is NOT joined (counted by the caller), never guessed.
 */
export interface RowOrder {
	readonly inverted: boolean;
	readonly sideRead: SideRead | null;
	/** D66: the action as read, `Open Buy` / `Close Short` ... (see `sideActionOf`). */
	readonly sideAction: string | null;
	readonly brokerOrder: string | null;
}

/** The decision(s) joined to a pipeline row: `phase` null / `ambiguous` = no unique answer, shown `?`. */
export interface Target {
	readonly phase: Phase | null;
	readonly ambiguous: boolean;
	readonly decision: OrderDecision;
}

/** A row no order record is joined to: its side as read (entry or exit), and no Broker order (a dash). */
export function orderAsRead(row: TspRow): RowOrder {
	if (row.entry === '' && row.exit === '')
		return { inverted: false, sideRead: null, sideAction: null, brokerOrder: null };
	if (row.entry !== '' && row.exit !== '')
		return { inverted: false, sideRead: '?', sideAction: '?', brokerOrder: null };
	const phase: Phase = row.entry !== '' ? 'open' : 'close';
	const sideRead = sideOfType(row.entry !== '' ? row.entry : row.exit);
	return {
		inverted: false,
		sideRead,
		sideAction: sideActionOf(sideRead, phase),
		brokerOrder: null,
	};
}

/**
 * The side of the POSITION an effective AC closes: the side read of the AO that opened the ticket (`ticketSide`, D66),
 * like the executor (it closes the ledger ticket, never the AC row's own read side). When the ticket side is unknown the
 * AC row's own side is used; an AC read as FSA with no known ticket side is `?`.
 */
function closedSideOf(side: SideRead, decision: OrderDecision): SideRead {
	const ticket = decision.ticketSide;
	if (ticket === 'Buy' || ticket === 'Short') return ticket;
	return side === 'Shadow' ? '?' : side;
}

/**
 * The order of a row an order record is joined to. A refused order shows its reason (`No order (...)`; an AO read as
 * FSA is refused by the machine, `fsa`); an effective order is the side as read, the opposite when the decision is
 * inverted (an InV action of an iSP window, or the AC of such a ticket). An effective AC read as FSA (F1) closes the
 * ticket of its AO: its broker side is the one of the AO's side (`ticketSide`), `?` when that is unknown.
 */
export function orderJoined(row: TspRow, target: Target): RowOrder {
	const { decision } = target;
	const phase: Phase | null =
		target.phase ??
		(row.entry !== '' && row.exit === ''
			? 'open'
			: row.exit !== '' && row.entry === ''
				? 'close'
				: null);
	if (target.ambiguous)
		return {
			inverted: decision.effective && decision.inverted,
			sideRead: '?',
			sideAction: '?',
			brokerOrder: '?',
		};
	const field = phase === 'open' ? row.entry : phase === 'close' ? row.exit : '';
	const side: SideRead = phase === null ? '?' : (sideOfType(field) ?? '?');
	if (!decision.effective && decision.reason !== null)
		return {
			inverted: false,
			sideRead: side,
			sideAction: sideActionOf(side, phase),
			brokerOrder: noOrderText(decision.reason),
		};
	const closesTicket = side === 'Shadow' && phase === 'close';
	return {
		inverted: decision.inverted && (side !== 'Shadow' || closesTicket),
		sideRead: side,
		sideAction: sideActionOf(side, phase),
		brokerOrder: brokerOrderOf(
			phase === 'close' ? closedSideOf(side, decision) : side,
			phase,
			decision.inverted,
		),
	};
}

const labelsOf = (row: TspRow): Set<string> =>
	new Set(storyCharParts(row.source.cells.AQGTAtype ?? '').map(storyLabelOf));

const fieldOfDecision = (row: TspRow, decision: OrderDecision): string =>
	decision.phase === 'open' ? row.entry : row.exit;

/**
 * The pipeline rows one order record is joined to (see `joinOrders`): the rows whose AQGTAtype holds its label and
 * whose EntryType (AO) / ExitType (AC) is set; else the non-FSA entry / exit rows of the minute that have NO story
 * label of its own. `ambiguous` = several unlabelled candidates.
 */
function rowsOfDecision(
	minuteRows: readonly TspRow[],
	decision: OrderDecision,
): { readonly rows: readonly TspRow[]; readonly ambiguous: boolean } {
	const labelled = minuteRows.filter(
		(row) => fieldOfDecision(row, decision) !== '' && labelsOf(row).has(decision.label),
	);
	if (labelled.length > 0) return { rows: labelled, ambiguous: false };
	const candidates = minuteRows.filter(
		(row) =>
			fieldOfDecision(row, decision) !== '' &&
			sideOfType(fieldOfDecision(row, decision)) !== 'Shadow' &&
			labelsOf(row).size === 0,
	);
	return { rows: candidates, ambiguous: candidates.length > 1 };
}

/**
 * The side read of one order record from the rows of its chart-minute: the side every joined row agrees on; null when
 * no row is joined, the join is ambiguous or the rows disagree. The machine uses it to refuse an AO read as FSA (F1).
 */
export function sideOfDecision(
	minuteRows: readonly TspRow[],
	decision: OrderDecision,
): SideRead | null {
	const { rows, ambiguous } = rowsOfDecision(minuteRows, decision);
	if (ambiguous) return null;
	const sides = new Set(rows.map((row) => sideOfType(fieldOfDecision(row, decision))));
	const [only] = [...sides];
	return sides.size === 1 && only ? only : null;
}

/**
 * Joins the order records of one chart-minute to the pipeline rows of that minute. Per record: the rows whose
 * AQGTAtype holds its label (without `InV `, tail or tag) and whose EntryType (AO) / ExitType (AC) is set; else the
 * unique non-FSA entry / exit of the minute that has NO story label of its own (the AO label can sit on the AQH exit
 * row, whose order row has an empty AQGTAtype, aeth 28 Sep 06:16); a row with a label of its own is another action and
 * is never taken for the order row (E9). Several unlabelled candidates are all ambiguous (`?`); none = unjoined (the
 * row stays a dash). Returns how many records stayed unjoined.
 */
export function joinOrders(
	minuteRows: readonly TspRow[],
	decisions: readonly OrderDecision[],
	targets: Map<string, Target>,
): number {
	let unjoined = 0;
	const add = (row: TspRow, decision: OrderDecision, ambiguous: boolean) => {
		const prev = targets.get(row.id);
		if (!prev) {
			targets.set(row.id, { phase: decision.phase, ambiguous, decision });
			return;
		}
		const same =
			prev.phase === decision.phase &&
			prev.decision.effective === decision.effective &&
			prev.decision.inverted === decision.inverted &&
			prev.decision.reason === decision.reason;
		targets.set(row.id, {
			phase: same ? decision.phase : null,
			ambiguous: prev.ambiguous || ambiguous || !same,
			decision: prev.decision,
		});
	};
	for (const decision of decisions) {
		const { rows, ambiguous } = rowsOfDecision(minuteRows, decision);
		if (rows.length === 0) unjoined += 1;
		for (const row of rows) add(row, decision, ambiguous);
	}
	return unjoined;
}
